---
"@pithy-sh/basin": patch
---

`sync()` refuses a token that is not an active API token before it creates a sink, because a sink keeps its token for life and a short-lived one stops it committing without an error.
