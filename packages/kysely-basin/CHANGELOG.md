# kysely-basin

## 0.3.1

### Patch Changes

- [#1144](https://github.com/pithy-sh/pithy/pull/1144) [`6d55f73`](https://github.com/pithy-sh/pithy/commit/6d55f731f408beaf2608deb58a44799bb39a26ce) Thanks [@kingmesal](https://github.com/kingmesal)! - The guard now refuses a window function inside a predicate subquery, and `IN (subquery)` inside a `CASE` in the select list, as Basin SQL does, so the emulator fails where Basin would.

## 0.3.0

### Minor Changes

- [#1121](https://github.com/pithy-sh/pithy/pull/1121) [`80223dd`](https://github.com/pithy-sh/pithy/commit/80223dd21c3797c323e5d7e06643286be2791246) Thanks [@kingmesal](https://github.com/kingmesal)! - A system job can name its tables. A query under it reads only those across tenants, and every other tenant-guarded table still takes `tenantField = ?`.

## 0.2.0

### Minor Changes

- [#1104](https://github.com/pithy-sh/pithy/pull/1104) [`5b2482d`](https://github.com/pithy-sh/pithy/commit/5b2482d97f8436da674ddaeb5328e47e9497947e) Thanks [@kingmesal](https://github.com/kingmesal)! - A declared system job can read every tenant in one time-bounded Basin query, so a cross-tenant job scans its window once instead of once per tenant.

## 0.1.0

### Minor Changes

- [#1093](https://github.com/pithy-sh/pithy/pull/1093) [`8be8ab2`](https://github.com/pithy-sh/pithy/commit/8be8ab21376ffa0e853f07ac2abafd0814e8c550) Thanks [@kingmesal](https://github.com/kingmesal)! - `kysely-basin` is a Kysely dialect for Cloudflare Basin SQL. It refuses SQL that Basin does not run, and queries that skip a required tenant or time filter, before the query is sent.

- [#1094](https://github.com/pithy-sh/pithy/pull/1094) [`8f1e37e`](https://github.com/pithy-sh/pithy/commit/8f1e37eefdb8ff8ffe8501d04e3f84e205c5a65e) Thanks [@kingmesal](https://github.com/kingmesal)! - `kysely-basin` now refuses, before the query is sent, every construct Cloudflare Basin SQL is known to refuse, never emits SQL Basin rejects, and reports Basin's error codes by what they mean.
