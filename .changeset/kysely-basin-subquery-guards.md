---
"kysely-basin": patch
---

The guard now refuses a window function inside a predicate subquery, and `IN (subquery)` inside a `CASE` in the select list, as Basin SQL does, so the emulator fails where Basin would.
