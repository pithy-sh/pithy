---
"@pithy-sh/auth": patch
"@pithy-sh/cli": patch
---

Each app, Worker and environment now gets its own rate limits. Apps in one Cloudflare account used to share them. Existing projects keep their ids, and `pithy doctor` names the ones to change.
