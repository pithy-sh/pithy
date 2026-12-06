---
"@pithy-sh/lakehouse": patch
---

`pithy seed` says to wait for the marker row `pithy lakehouse sync` sends, not for a recent row, when a table has no storage yet.
