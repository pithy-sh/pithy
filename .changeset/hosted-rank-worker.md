---
"@pithy-sh/leaderboard": minor
"@pithy-sh/cli": minor
---

`pithy deploy` now runs the leaderboard's rank worker when your config needs it, so `retain`, `retainDays` and materialized rank take effect on a deployment. Its first run deletes every closed window past your limit, for good.

`pithy deploy` also composes every kit Worker's config for the environment you deploy to. A `pithy.config.ts` that varies by environment ships prod's settings to prod.
