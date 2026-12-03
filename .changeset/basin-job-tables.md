---
"@pithy-sh/basin": minor
"kysely-basin": minor
---

A system job can name its tables. A query under it reads only those across tenants, and every other tenant-guarded table still takes `tenantField = ?`.
