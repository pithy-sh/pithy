---
"@pithy-sh/basin": minor
---

`sync()` sends a marker row into each new stable-stream table so its sink commits and the table exists, so a backfill into a quiet table no longer waits on live traffic.
