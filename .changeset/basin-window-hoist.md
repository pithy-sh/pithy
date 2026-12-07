---
"@pithy-sh/basin": patch
---

A latest-wins or deduped table read inside `IN`, `EXISTS` or a scalar subquery now works: `@pithy-sh/basin` moves its window to a top-level CTE, where Basin SQL accepts it.
