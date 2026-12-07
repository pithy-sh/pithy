---
"@pithy-sh/basin": minor
---

`sync({ repair })` and `basin sync --repair` rebuild a table's sink and pipeline while its Iceberg table does not exist yet, keeping the manifest, so a sink created with the wrong token can be replaced.
