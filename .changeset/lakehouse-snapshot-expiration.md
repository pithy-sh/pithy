---
"@pithy-sh/lakehouse": minor
"@pithy-sh/basin": minor
"@pithy-sh/cli": minor
---

`pithy lakehouse sync` now turns on snapshot expiration, so a row you erase leaves R2 after about a week, once Basin's maintenance runs. When it runs is Cloudflare's schedule, not Pithy's. A table can keep its snapshots longer, or opt out. Run it once in each environment after you upgrade, then commit the lockfile and redeploy: until the sync an erase says the bytes may stay, and until the redeploy the account purge's attestation does too.
