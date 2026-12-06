---
"@pithy-sh/basin": minor
---

`sync()` checks catalog maintenance before it creates anything, and refuses a table that sets compaction or snapshot expiration while the catalog has no maintenance credential, or expiration while the catalog has it off, naming the calls that fix it. Compaction never ran without that credential.
