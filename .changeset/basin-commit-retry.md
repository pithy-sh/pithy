---
"@pithy-sh/basin": minor
---

A table commit that Basin rate-limits or fails on its side is retried with backoff, like a conflict, so a backfill no longer dies on the first one. A rate limit is a new `rate_limited` error kind, and it is retryable.
