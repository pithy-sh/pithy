---
"@pithy-sh/basin": patch
"@pithy-sh/lakehouse": patch
"@pithy-sh/cli": patch
---

A backfill rerun after a schema change now replaces the day in every version, so a plain read counts each row once.
