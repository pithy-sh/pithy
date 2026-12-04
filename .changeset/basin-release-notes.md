---
"@pithy-sh/basin": patch
---

Three notes 0.2.0 left out. A custom `TableWriter` must now implement `clearDay`, which a backfill calls to clear a day's keys from an older version; the catalog and local writers have it. `sync()` here applies the snapshot expiration a table declares and sets no default; only `pithy lakehouse sync` gives every table seven days with one kept. `insert()` never retries an ingest request itself, since one that got no answer may have landed.
