---
"@pithy-sh/basin": minor
---

`backfill()` takes `daysPerCommit` to write several consecutive days in one catalog commit, so a long history backfills in a fraction of the time.

A `writer` of your own must answer `days` for a commit of several days. A backfill that gets only totals for one is refused, since its result could not say what each day took.
