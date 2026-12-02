# kysely-basin

## 0.1.0

### Minor Changes

- [#1093](https://github.com/pithy-sh/pithy/pull/1093) [`8be8ab2`](https://github.com/pithy-sh/pithy/commit/8be8ab21376ffa0e853f07ac2abafd0814e8c550) Thanks [@kingmesal](https://github.com/kingmesal)! - `kysely-basin` is a Kysely dialect for Cloudflare Basin SQL. It refuses SQL that Basin does not run, and queries that skip a required tenant or time filter, before the query is sent.

- [#1094](https://github.com/pithy-sh/pithy/pull/1094) [`8f1e37e`](https://github.com/pithy-sh/pithy/commit/8f1e37eefdb8ff8ffe8501d04e3f84e205c5a65e) Thanks [@kingmesal](https://github.com/kingmesal)! - `kysely-basin` now refuses, before the query is sent, every construct Cloudflare Basin SQL is known to refuse, never emits SQL Basin rejects, and reports Basin's error codes by what they mean.
