---
"@pithy-sh/basin": patch
"@pithy-sh/lakehouse": patch
---

A large insert that fails part-way over HTTP now says which rows landed and which to send again, so a retry writes each row once.
