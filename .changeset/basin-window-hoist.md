---
"@pithy-sh/basin": patch
---

A latest-wins or deduped table read inside an `IN`, `EXISTS` or scalar subquery in `WHERE`, `HAVING` or `ON` now works: `@pithy-sh/basin` moves its window to a top-level CTE, where Basin SQL accepts it.
