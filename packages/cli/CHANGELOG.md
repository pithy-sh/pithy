# @pithy-sh/cli

## 0.34.1

### Patch Changes

- [#1162](https://github.com/pithy-sh/pithy/pull/1162) [`226e2e0`](https://github.com/pithy-sh/pithy/commit/226e2e071eb68ba0d6a2360334b1186502ad135d) Thanks [@kingmesal](https://github.com/kingmesal)! - Each app, Worker and environment now gets its own rate limits. Apps in one Cloudflare account used to share them. Existing projects keep their ids, and `pithy doctor` names the ones to change.

## 0.34.0

### Minor Changes

- [#1154](https://github.com/pithy-sh/pithy/pull/1154) [`86230c2`](https://github.com/pithy-sh/pithy/commit/86230c27294dc312849fd45935327ffb97e186db) Thanks [@kingmesal](https://github.com/kingmesal)! - Guests can now have accounts. Turn on `methods.guest` and an app gets one on first launch, gated by attestation. Add an email later and the account keeps its id.

- [#1158](https://github.com/pithy-sh/pithy/pull/1158) [`81904b5`](https://github.com/pithy-sh/pithy/commit/81904b5519cda116f2e4f0b543560ca8e258ea6a) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy deploy` now runs the leaderboard's rank worker when your config needs it, so `retain`, `retainDays` and materialized rank take effect on a deployment. Its first run deletes every closed window past your limit, for good.
  
  `pithy deploy` also composes every kit Worker's config for the environment you deploy to. A `pithy.config.ts` that varies by environment ships prod's settings to prod.

- [#1157](https://github.com/pithy-sh/pithy/pull/1157) [`f9f6d68`](https://github.com/pithy-sh/pithy/commit/f9f6d6834948e161af952ff34fbda2dfa4ad2caf) Thanks [@kingmesal](https://github.com/kingmesal)! - Operators can now reset an abusive handle. The player gets a random one and can pick another right away. The old handle is blocked until an operator unblocks it.

### Patch Changes

- Updated dependencies [[`86230c2`](https://github.com/pithy-sh/pithy/commit/86230c27294dc312849fd45935327ffb97e186db), [`f9f6d68`](https://github.com/pithy-sh/pithy/commit/f9f6d6834948e161af952ff34fbda2dfa4ad2caf)]:
  - @pithy-sh/core@0.30.0
  - @pithy-sh/email@0.13.0
  - @pithy-sh/ui-react@0.10.0
  - @pithy-sh/ui-react-native@0.5.0
  - @pithy-sh/cloudflare@0.13.1
  - @pithy-sh/secrets@0.7.2
  - @pithy-sh/turnstile@0.10.2

## 0.33.0

### Minor Changes

- [#1120](https://github.com/pithy-sh/pithy/pull/1120) [`deebf8d`](https://github.com/pithy-sh/pithy/commit/deebf8df7231886f5c19035c6b57f0a725e62442) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy lakehouse sync` now turns on snapshot expiration, so a row you erase leaves R2 after about a week, once Basin's maintenance runs. When it runs is Cloudflare's schedule, not Pithy's. A table can keep its snapshots longer, or opt out. Run it once in each environment after you upgrade, then commit the lockfile and redeploy: until the sync an erase says the bytes may stay, and until the redeploy the account purge's attestation does too.

- [#1121](https://github.com/pithy-sh/pithy/pull/1121) [`80223dd`](https://github.com/pithy-sh/pithy/commit/80223dd21c3797c323e5d7e06643286be2791246) Thanks [@kingmesal](https://github.com/kingmesal)! - A lakehouse can declare a system job in config, so a rollup or schedule can read every tenant in one guarded query, from code and never from a request.

### Patch Changes

- [#1124](https://github.com/pithy-sh/pithy/pull/1124) [`0455db5`](https://github.com/pithy-sh/pithy/commit/0455db5a9a1989417c49ae69afaa285e07492d9d) Thanks [@kingmesal](https://github.com/kingmesal)! - A backfill rerun after a schema change now replaces the day in every version, so a plain read counts each row once.

## 0.32.0

### Minor Changes

- [#1110](https://github.com/pithy-sh/pithy/pull/1110) [`35a2f5d`](https://github.com/pithy-sh/pithy/commit/35a2f5dabe6a1280ac6a17577155bafe6983fc87) Thanks [@kingmesal](https://github.com/kingmesal)! - Backfill moves existing history into a Basin table day by day, so a time-bounded read of a past window finds it.

- [#1111](https://github.com/pithy-sh/pithy/pull/1111) [`0c433dd`](https://github.com/pithy-sh/pithy/commit/0c433ddccbee5f95cd640c1f109d4f0381023c1a) Thanks [@kingmesal](https://github.com/kingmesal)! - A Basin table now keeps one stream for life, so a Worker's stream binding never changes and a schema change no longer needs a redeploy.

- [#1098](https://github.com/pithy-sh/pithy/pull/1098) [`58b2a2e`](https://github.com/pithy-sh/pithy/commit/58b2a2e8d4fa0cf0211fcd5fff9f67e67e637463) Thanks [@kingmesal](https://github.com/kingmesal)! - Declare a Zod object, and `pithy lakehouse sync` builds the Iceberg table, the stream and the sink behind it. `c.var.lakehouse` gives typed writes and typed queries.

- [#1108](https://github.com/pithy-sh/pithy/pull/1108) [`6129ec7`](https://github.com/pithy-sh/pithy/commit/6129ec7ab4bb4d3c85eda1e0b8c7fdc7f1205664) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy dev` runs your lakehouse tables on DuckDB locally, `pithy lakehouse materialize` and `pithy lakehouse delete` run rollups and deletes from the CLI, and `--lakehouse` gives a feature environment the real thing. Saved queries run locally too, held to the same guards, and the local store answers `EXPLAIN FORMAT JSON` with an approximate estimate. A feature bucket aborts incomplete uploads after a day, once R2 runs its rule, and `pithy feature destroy` tears down the rest and names a bucket a sink's leftover upload keeps, rather than reporting it deleted. Running it again then deletes the bucket.

- [#1101](https://github.com/pithy-sh/pithy/pull/1101) [`57c5d31`](https://github.com/pithy-sh/pithy/commit/57c5d3164f9b64ae67968ee67ceed2f1cdfbcd5b) Thanks [@kingmesal](https://github.com/kingmesal)! - Name a query once and call it forever — from your app, your dashboard or your agent — with what it costs and how often it runs recorded against it.

- [#1112](https://github.com/pithy-sh/pithy/pull/1112) [`2ab1d46`](https://github.com/pithy-sh/pithy/commit/2ab1d46c415c5ef10c2b0406424de5dc56b38fe1) Thanks [@kingmesal](https://github.com/kingmesal)! - A saved query can run on a schedule as its owner, writing its result into another Basin table within its cost ceiling, so dashboards read rollups instead of raw events.
  
  Security: `schedules: true` widens the application's runtime token with Basin Catalog Write and R2 Write, so every Worker holding that token can write R2 data, including the tables of lakehouses that do not schedule. It is opt-in: a project with no scheduling lakehouse keeps R2 Read, and saved queries alone never widen it. A run executes only while its owner holds the saved query's power, checked at the start of every run. Caller-bound parameters come only from the schedule, so a request cannot widen a run's tenant.

### Patch Changes

- Updated dependencies [[`35a2f5d`](https://github.com/pithy-sh/pithy/commit/35a2f5dabe6a1280ac6a17577155bafe6983fc87), [`58b2a2e`](https://github.com/pithy-sh/pithy/commit/58b2a2e8d4fa0cf0211fcd5fff9f67e67e637463), [`6129ec7`](https://github.com/pithy-sh/pithy/commit/6129ec7ab4bb4d3c85eda1e0b8c7fdc7f1205664), [`57c5d31`](https://github.com/pithy-sh/pithy/commit/57c5d3164f9b64ae67968ee67ceed2f1cdfbcd5b), [`2ab1d46`](https://github.com/pithy-sh/pithy/commit/2ab1d46c415c5ef10c2b0406424de5dc56b38fe1)]:
  - @pithy-sh/core@0.29.0
  - @pithy-sh/cloudflare@0.13.0
  - @pithy-sh/email@0.12.1
  - @pithy-sh/secrets@0.7.1
  - @pithy-sh/turnstile@0.10.1

## 0.31.0

### Minor Changes

- [#1074](https://github.com/pithy-sh/pithy/pull/1074) [`615f790`](https://github.com/pithy-sh/pithy/commit/615f7904d08e30e0b4c11d195ac81191d14254b9) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker loads each capability's routes, schemas and messages on the first request that needs them, not at startup, so it starts in a fraction of the CPU and stays well inside Cloudflare's startup limit. A capability built outside the kit hands core a loader for its routes; see the capability guide.

- [#1079](https://github.com/pithy-sh/pithy/pull/1079) [`0520147`](https://github.com/pithy-sh/pithy/commit/05201479b4e0201f8b68d6333e41e0a96d526d5b) Thanks [@kingmesal](https://github.com/kingmesal)! - `auth({ handles: true })` gives each player a unique public handle, checked by the text moderator and purged with the account, and leaderboard reads return it beside each entry with `include=handle`.

### Patch Changes

- Updated dependencies [[`615f790`](https://github.com/pithy-sh/pithy/commit/615f7904d08e30e0b4c11d195ac81191d14254b9), [`0520147`](https://github.com/pithy-sh/pithy/commit/05201479b4e0201f8b68d6333e41e0a96d526d5b)]:
  - @pithy-sh/core@0.28.0
  - @pithy-sh/email@0.12.0
  - @pithy-sh/secrets@0.7.0
  - @pithy-sh/turnstile@0.10.0
  - @pithy-sh/cloudflare@0.12.0

## 0.30.0

### Minor Changes

- [#1075](https://github.com/pithy-sh/pithy/pull/1075) [`391b42a`](https://github.com/pithy-sh/pithy/commit/391b42a3cc2793dd9366b58ad50c105af96a0a72) Thanks [@kingmesal](https://github.com/kingmesal)! - `auth({ methods: { magicLink, emailOtp } })` turns email sign-in off, routes and all, or on in one environment only.

- [#1064](https://github.com/pithy-sh/pithy/pull/1064) [`eb4e770`](https://github.com/pithy-sh/pithy/commit/eb4e770abd44b560388981e025e773b840597e7b) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy init` composes payments when `--ios-rail`, `--android-rail` or `--web-rail` names a rail, and takes `--billing-subject user` or `organization`. A mobile project now sells through Apple and Google from its first commit.

- [#1073](https://github.com/pithy-sh/pithy/pull/1073) [`29cccdf`](https://github.com/pithy-sh/pithy/commit/29cccdfa2f85a55d6216616c548069e1fb5bf708) Thanks [@kingmesal](https://github.com/kingmesal)! - `describeRoute({ rateLimit })` limits a route per user or per address, with the binding written for you, and an oversized body answers `413` through `PayloadTooLargeError`.

- [#1063](https://github.com/pithy-sh/pithy/pull/1063) [`63d293c`](https://github.com/pithy-sh/pithy/commit/63d293ce80d1a16329c6a2bfbd8d8008f445740e) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy-games` designs and playtests single-player games: `new-game` adds `multiplayer` only when players share a room, `game-design` plans server-verified runs instead of rooms, and `playtest` plays a run and checks the server's verdict.

### Patch Changes

- [#1065](https://github.com/pithy-sh/pithy/pull/1065) [`1f8a951`](https://github.com/pithy-sh/pithy/commit/1f8a9517f64052d304288aac0bc9fec7dd42651d) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy init --react-native` and `pithy ui add react-native` pin React to the version React Native's renderer requires, so a new Expo app launches and passes `expo-doctor`. An app scaffolded on 0.29.0 or earlier is fixed by `bunx expo install react@19.2.3 react-dom@19.2.3 @types/react@~19.2.4`, and `pithy doctor` now says so.

- [#1076](https://github.com/pithy-sh/pithy/pull/1076) [`18e5615`](https://github.com/pithy-sh/pithy/commit/18e5615165b188a0171f381279e31f58a6414510) Thanks [@kingmesal](https://github.com/kingmesal)! - `requireAuth()` narrows `c.var.auth` for your own routes, and `@pithy-sh/auth` ships a helper that signs a seeded user in inside the Workers test pool.
- Updated dependencies [[`391b42a`](https://github.com/pithy-sh/pithy/commit/391b42a3cc2793dd9366b58ad50c105af96a0a72), [`eb4e770`](https://github.com/pithy-sh/pithy/commit/eb4e770abd44b560388981e025e773b840597e7b), [`74567f8`](https://github.com/pithy-sh/pithy/commit/74567f80ddd562412af53ec1910deb9200f06235), [`1f8a951`](https://github.com/pithy-sh/pithy/commit/1f8a9517f64052d304288aac0bc9fec7dd42651d), [`01a4d7c`](https://github.com/pithy-sh/pithy/commit/01a4d7c802aa5084ba6788b5446922836504f59d), [`29cccdf`](https://github.com/pithy-sh/pithy/commit/29cccdfa2f85a55d6216616c548069e1fb5bf708), [`d6293f6`](https://github.com/pithy-sh/pithy/commit/d6293f63802dc0414abcde48bff62bc36f41bc7c)]:
  - @pithy-sh/ui-react@0.9.0
  - @pithy-sh/ui-react-native@0.4.0
  - @pithy-sh/core@0.27.0
  - @pithy-sh/cloudflare@0.11.1
  - @pithy-sh/email@0.11.2
  - @pithy-sh/secrets@0.6.15
  - @pithy-sh/turnstile@0.9.3

## 0.29.0

### Minor Changes

- [#1054](https://github.com/pithy-sh/pithy/pull/1054) [`334ffe3`](https://github.com/pithy-sh/pithy/commit/334ffe39d4f28c12d6c80b40327df60f46011e50) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy deploy` gets through a Worker's first deploy even when Cloudflare is slow to show the new Worker, and skips an app Worker whose built bundle and config are already live.

### Patch Changes

- Updated dependencies [[`334ffe3`](https://github.com/pithy-sh/pithy/commit/334ffe39d4f28c12d6c80b40327df60f46011e50)]:
  - @pithy-sh/core@0.26.0
  - @pithy-sh/cloudflare@0.11.0
  - @pithy-sh/email@0.11.1
  - @pithy-sh/secrets@0.6.14
  - @pithy-sh/turnstile@0.9.2

## 0.28.1

### Patch Changes

- Updated dependencies [[`928aeb1`](https://github.com/pithy-sh/pithy/commit/928aeb17d5eafba2751b902bdc6abad416cfe56e), [`0d3be61`](https://github.com/pithy-sh/pithy/commit/0d3be612809df0f37e3f40428a9aa89e2326fa73)]:
  - @pithy-sh/core@0.25.0
  - @pithy-sh/email@0.11.0
  - @pithy-sh/cloudflare@0.10.8
  - @pithy-sh/secrets@0.6.13
  - @pithy-sh/turnstile@0.9.1

## 0.28.0

### Minor Changes

- [#1038](https://github.com/pithy-sh/pithy/pull/1038) [`5e09159`](https://github.com/pithy-sh/pithy/commit/5e09159dd34e845573a4f555afdb4f5f01443c86) Thanks [@kingmesal](https://github.com/kingmesal)! - Auth's sign-in routes accept a native attestation in place of a Turnstile token, with a test mode for simulators and CI.

- [#1040](https://github.com/pithy-sh/pithy/pull/1040) [`7c74c34`](https://github.com/pithy-sh/pithy/commit/7c74c34fce219f30fa5aa6e5e2e8e25372049770) Thanks [@kingmesal](https://github.com/kingmesal)! - The React Native app attests on iOS and Android, and names the gate's refusal instead of a bare 403.

### Patch Changes

- [#1037](https://github.com/pithy-sh/pithy/pull/1037) [`fa58018`](https://github.com/pithy-sh/pithy/commit/fa58018e59a4006fef969c39f00ddfdd9892aa5b) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add` now writes a test rate limiter with its `namespace_id`, so it typechecks, and fills the id into one written without it. Running it again no longer rewrites `wrangler.jsonc`.
- Updated dependencies [[`5e09159`](https://github.com/pithy-sh/pithy/commit/5e09159dd34e845573a4f555afdb4f5f01443c86), [`8538a41`](https://github.com/pithy-sh/pithy/commit/8538a41f35ef494c999c90c675683b572eed1a4f), [`7c74c34`](https://github.com/pithy-sh/pithy/commit/7c74c34fce219f30fa5aa6e5e2e8e25372049770)]:
  - @pithy-sh/core@0.24.0
  - @pithy-sh/ui-react-native@0.3.0
  - @pithy-sh/ui-react@0.8.0
  - @pithy-sh/turnstile@0.9.0
  - @pithy-sh/cloudflare@0.10.7
  - @pithy-sh/email@0.10.7
  - @pithy-sh/secrets@0.6.12

## 0.27.1

### Patch Changes

- [#1017](https://github.com/pithy-sh/pithy/pull/1017) [`e91605e`](https://github.com/pithy-sh/pithy/commit/e91605e81c347b644e6de6e4997e702d0c533bba) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy doctor` treats a checkout nothing has set up as not set up rather than failing, so CI runs it without `pithy setup`.

## 0.27.0

### Minor Changes

- [#1013](https://github.com/pithy-sh/pithy/pull/1013) [`6889209`](https://github.com/pithy-sh/pithy/commit/6889209c48ef9df9e1511432fe1b070d98f57af7) Thanks [@kingmesal](https://github.com/kingmesal)! - A number var written as text must be a plain decimal; padded and exponent forms fall back to the default instead of parsing.

### Patch Changes

- [#1012](https://github.com/pithy-sh/pithy/pull/1012) [`35a4dea`](https://github.com/pithy-sh/pithy/commit/35a4deaf8d6807359a3ab31cc3c030dc14738e20) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add --dry-run` says when a capability is already wired, and plans only the edits it would make.

- [#1014](https://github.com/pithy-sh/pithy/pull/1014) [`88e79b3`](https://github.com/pithy-sh/pithy/commit/88e79b3c6fbae851a3733f5464a9173185f3a2ac) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy doctor` fails when a Worker's environment drops a var it declares, so CI catches it.

- [#1011](https://github.com/pithy-sh/pithy/pull/1011) [`5dcfb90`](https://github.com/pithy-sh/pithy/commit/5dcfb908cbf666389d60c9bb09cec4a4c4d05c17) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy worker sync` asks you to export a Workflow class only when main does not export it.
- Updated dependencies [[`6889209`](https://github.com/pithy-sh/pithy/commit/6889209c48ef9df9e1511432fe1b070d98f57af7), [`197657e`](https://github.com/pithy-sh/pithy/commit/197657e0bf1f60f656291c6f03e70991bcc90838)]:
  - @pithy-sh/core@0.23.0
  - @pithy-sh/cloudflare@0.10.6
  - @pithy-sh/email@0.10.6
  - @pithy-sh/secrets@0.6.11
  - @pithy-sh/turnstile@0.8.7

## 0.26.0

### Minor Changes

- [#1005](https://github.com/pithy-sh/pithy/pull/1005) [`684b598`](https://github.com/pithy-sh/pithy/commit/684b5988cf7f067907ca917b0aa3a160201b19cd) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker declares its own vars in `pithy.config.ts`, `pithy worker sync` writes them into every environment, and `pithy doctor` names a stanza that drops one.

### Patch Changes

- [#1001](https://github.com/pithy-sh/pithy/pull/1001) [`93ad9a2`](https://github.com/pithy-sh/pithy/commit/93ad9a2fb2a4060c110bd118440723ee08d94b99) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add` declares the packages its test bindings import at the root, so the Workers tests run after a clean install.

- [#1002](https://github.com/pithy-sh/pithy/pull/1002) [`ab95bb4`](https://github.com/pithy-sh/pithy/commit/ab95bb4af1510aea50a823918b864e630dba1812) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy upgrade --packages` says when it held a release back, and which command takes it.

- [#1004](https://github.com/pithy-sh/pithy/pull/1004) [`f981136`](https://github.com/pithy-sh/pithy/commit/f98113667b52e62adb3c87fb9afc0da20dc00719) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy worker sync --dry-run` shows what it would write, and doctor flags a capability declared twice.

- [#1000](https://github.com/pithy-sh/pithy/pull/1000) [`65ed79c`](https://github.com/pithy-sh/pithy/commit/65ed79ced4cc5ed92db76896c31e1ec47bbfc5f2) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy feature create` warns that a worktree resolves packages from the main checkout, and the testing docs cover Workflow instance ids.
- Updated dependencies [[`f981136`](https://github.com/pithy-sh/pithy/commit/f98113667b52e62adb3c87fb9afc0da20dc00719), [`684b598`](https://github.com/pithy-sh/pithy/commit/684b5988cf7f067907ca917b0aa3a160201b19cd), [`358f6c4`](https://github.com/pithy-sh/pithy/commit/358f6c425d916a3976a6dd909f930d2bbd17ec88)]:
  - @pithy-sh/core@0.22.0
  - @pithy-sh/cloudflare@0.10.5
  - @pithy-sh/email@0.10.5
  - @pithy-sh/secrets@0.6.10
  - @pithy-sh/turnstile@0.8.6

## 0.25.0

### Minor Changes

- [#992](https://github.com/pithy-sh/pithy/pull/992) [`95d7e43`](https://github.com/pithy-sh/pithy/commit/95d7e43fc18408e915e57d3f7512b0d7af56abe4) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy workflow trigger` starts any Workflow by hand, with validated params and an optional instance id.

### Patch Changes

- [#993](https://github.com/pithy-sh/pithy/pull/993) [`eed536b`](https://github.com/pithy-sh/pithy/commit/eed536ba71f48a92f8623155ff461e111db73c56) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add` finds packages installed in a Worker's own folder, and writes the dependency and the import where they belong.

- [#990](https://github.com/pithy-sh/pithy/pull/990) [`dfb0986`](https://github.com/pithy-sh/pithy/commit/dfb09868bc6650779ed618f6a0837e92134de907) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add` writes the test bindings a capability needs, so the first Workers test after `pithy add secrets` passes.

- [#991](https://github.com/pithy-sh/pithy/pull/991) [`3a5fa62`](https://github.com/pithy-sh/pithy/commit/3a5fa6273d99ef254d44d2bb461f59e34c1ded29) Thanks [@kingmesal](https://github.com/kingmesal)! - A config that will not load now says which file and line broke it, and the lint safeguards catch the syntax before the CLI does.

- [#989](https://github.com/pithy-sh/pithy/pull/989) [`7395c91`](https://github.com/pithy-sh/pithy/commit/7395c91654946e1d6fbab8d6a011009ba5c90d29) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy worker sync` writes every binding your app declares, D1 and R2 included.

- [#988](https://github.com/pithy-sh/pithy/pull/988) [`2e8a745`](https://github.com/pithy-sh/pithy/commit/2e8a74550d8cece7e248b9b0d365c519c258cc73) Thanks [@kingmesal](https://github.com/kingmesal)! - A feature worktree's `biome check` now checks its own files instead of none.
- Updated dependencies [[`dfb0986`](https://github.com/pithy-sh/pithy/commit/dfb09868bc6650779ed618f6a0837e92134de907), [`5504976`](https://github.com/pithy-sh/pithy/commit/5504976482aeaea000fa212524f0353a27310da1), [`95d7e43`](https://github.com/pithy-sh/pithy/commit/95d7e43fc18408e915e57d3f7512b0d7af56abe4)]:
  - @pithy-sh/core@0.21.0
  - @pithy-sh/secrets@0.6.9
  - @pithy-sh/email@0.10.4
  - @pithy-sh/turnstile@0.8.5
  - @pithy-sh/cloudflare@0.10.4

## 0.24.2

### Patch Changes

- [#979](https://github.com/pithy-sh/pithy/pull/979) [`492ecbd`](https://github.com/pithy-sh/pithy/commit/492ecbdaa630c332b3722e9184e4b5f3e4ac092f) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy ui add` writes `happy-dom` `^21.0.4` into the app it scaffolds, the release with the fix for an import alias that could run host code.
- Updated dependencies [[`2017338`](https://github.com/pithy-sh/pithy/commit/2017338ad931cfb25abcf5934ca32a02d57d5ff5), [`492ecbd`](https://github.com/pithy-sh/pithy/commit/492ecbdaa630c332b3722e9184e4b5f3e4ac092f)]:
  - @pithy-sh/core@0.20.1
  - @pithy-sh/email@0.10.3

## 0.24.1

### Patch Changes

- [#957](https://github.com/pithy-sh/pithy/pull/957) [`8e02131`](https://github.com/pithy-sh/pithy/commit/8e02131b96ce4df55480c909dbf4e26e59fbb046) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy doctor` and `pithy worker sync` read a binding's `scope` and `resource` from the same manifests `pithy provision` does, so a global binding such as email suppressions is no longer reported as drifted or made per-environment.

- [#968](https://github.com/pithy-sh/pithy/pull/968) [`d8a6a18`](https://github.com/pithy-sh/pithy/commit/d8a6a180e4e4894e7a4bfb699547b7785e4b1704) Thanks [@kingmesal](https://github.com/kingmesal)! - An Expo app under pithy dev, web build and phone builds alike, calls the Worker in its own worktree, not the main checkout's.

- [#971](https://github.com/pithy-sh/pithy/pull/971) [`9890353`](https://github.com/pithy-sh/pithy/commit/98903531e255a9a5050d8a74983f9c6fd07c2791) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker that owns its database gets its own capability hosts, so its email sends and its audit chain is checkpointed.
  
  Security: A Worker that owned its database never had its audit chain checkpointed, so a change to its audit rows went undetected.

- [#956](https://github.com/pithy-sh/pithy/pull/956) [`ae1f805`](https://github.com/pithy-sh/pithy/commit/ae1f8050f0e7e2910e8c0732b2225a5b15cc4ee6) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy upgrade --packages` moves `@pithy-sh/*` ranges in every workspace member, not just the root and `apps/*`, so one install holds one version of each kit package.
- Updated dependencies [[`d8a6a18`](https://github.com/pithy-sh/pithy/commit/d8a6a180e4e4894e7a4bfb699547b7785e4b1704), [`9890353`](https://github.com/pithy-sh/pithy/commit/98903531e255a9a5050d8a74983f9c6fd07c2791), [`8193d4f`](https://github.com/pithy-sh/pithy/commit/8193d4f7a5ef0d5294f7b639f0d289dcd35dc050), [`398a62d`](https://github.com/pithy-sh/pithy/commit/398a62dd087756074971bfe73348f5eba34af805), [`6a6dadf`](https://github.com/pithy-sh/pithy/commit/6a6dadf73a2f9332800f0653b7e90da84911dbb8)]:
  - @pithy-sh/ui-react-native@0.2.2
  - @pithy-sh/core@0.20.0
  - @pithy-sh/email@0.10.2
  - @pithy-sh/secrets@0.6.8
  - @pithy-sh/ui-react@0.7.1
  - @pithy-sh/cloudflare@0.10.3
  - @pithy-sh/turnstile@0.8.4

## 0.24.0

### Minor Changes

- [#948](https://github.com/pithy-sh/pithy/pull/948) [`f48bc27`](https://github.com/pithy-sh/pithy/commit/f48bc27b3c00462a0dbd0b071fbe088e5ff38381) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker can own a binding. List it in `ownBindings` and `pithy provision` gives that Worker its own database, namespace, bucket or queue instead of sharing its sibling's.

### Patch Changes

- [#943](https://github.com/pithy-sh/pithy/pull/943) [`db748ff`](https://github.com/pithy-sh/pithy/commit/db748ffd2ee815440be40dc57c09ee8ff0dd8abf) Thanks [@kingmesal](https://github.com/kingmesal)! - A new React Native app's `app.config.ts` now loads under Expo 57, so `pithy dev` starts it beside the Workers.

- [#950](https://github.com/pithy-sh/pithy/pull/950) [`1269f29`](https://github.com/pithy-sh/pithy/commit/1269f2909007f68e35bc99fb26a5f6b7a00cdf05) Thanks [@kingmesal](https://github.com/kingmesal)! - Test your app's screens without a device: `pithy init --react-native` now scaffolds a Vitest project on the kit's native-module stand-ins, published as `@pithy-sh/ui-react-native/testing`.
- Updated dependencies [[`bc72a45`](https://github.com/pithy-sh/pithy/commit/bc72a45f5ea7119daa21b8d27aa15fbc454d23a3), [`db748ff`](https://github.com/pithy-sh/pithy/commit/db748ffd2ee815440be40dc57c09ee8ff0dd8abf), [`f8d03e6`](https://github.com/pithy-sh/pithy/commit/f8d03e613dc637c948a2ca81f42d5d874645e4d5), [`1269f29`](https://github.com/pithy-sh/pithy/commit/1269f2909007f68e35bc99fb26a5f6b7a00cdf05), [`f48bc27`](https://github.com/pithy-sh/pithy/commit/f48bc27b3c00462a0dbd0b071fbe088e5ff38381)]:
  - @pithy-sh/core@0.19.0
  - @pithy-sh/ui-react-native@0.2.1
  - @pithy-sh/cloudflare@0.10.2
  - @pithy-sh/email@0.10.1
  - @pithy-sh/secrets@0.6.7
  - @pithy-sh/turnstile@0.8.3

## 0.23.0

### Minor Changes

- [#940](https://github.com/pithy-sh/pithy/pull/940) [`7225148`](https://github.com/pithy-sh/pithy/commit/72251485c7be6669f3eabd96882d9ad75ebc17e3) Thanks [@kingmesal](https://github.com/kingmesal)! - Searching the users or the support inbox, and the reason an operator gives for a user export or an invitation listing, now travel in a POST body, never a URL, so nothing a person types lands in a request log. The user listing refuses the old `?search=`, and the GET forms of the inbox search, the export and the invitation listing are gone. Run `pithy dashboard connect` from this CLI or newer: an older one reads the new POST reads as writes and leaves their scopes out of the default grant.
  
  Security: A search term typed into the users or support search on the control plane, often a person's email address, and the free-text reason given for a user export or an invitation listing, were written to the customer's request logs, Workers observability and any proxy in between as query parameters.

### Patch Changes

- [#938](https://github.com/pithy-sh/pithy/pull/938) [`ba1da3c`](https://github.com/pithy-sh/pithy/commit/ba1da3c323707f52d04831399685167df4be61ab) Thanks [@kingmesal](https://github.com/kingmesal)! - Looking up one address on the suppression list, or the connections one person authorized, is now a POST with the address in the body, so it never lands in a request log. The listings now refuse the old `?email=` and `?principal=`.
  
  Security: An email address looked up through `GET /email/suppressions?email=`, or a principal through `GET /control-plane/connections?principal=`, was written to the customer's request logs, Workers observability and any proxy in between as a query parameter.
- Updated dependencies [[`ba1da3c`](https://github.com/pithy-sh/pithy/commit/ba1da3c323707f52d04831399685167df4be61ab), [`c286341`](https://github.com/pithy-sh/pithy/commit/c28634177e572427971b44afde974c5ebdb27ac1), [`7225148`](https://github.com/pithy-sh/pithy/commit/72251485c7be6669f3eabd96882d9ad75ebc17e3)]:
  - @pithy-sh/core@0.18.0
  - @pithy-sh/email@0.10.0
  - @pithy-sh/ui-react@0.7.0
  - @pithy-sh/ui-react-native@0.2.0
  - @pithy-sh/cloudflare@0.10.1
  - @pithy-sh/secrets@0.6.6
  - @pithy-sh/turnstile@0.8.2

## 0.22.0

### Minor Changes

- [#920](https://github.com/pithy-sh/pithy/pull/920) [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7) Thanks [@kingmesal](https://github.com/kingmesal)! - Support replies come from the inbox the customer wrote to, under the name of the person who answered.

- [#920](https://github.com/pithy-sh/pithy/pull/920) [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy support provision` routes each environment's inbound support address to its Worker by itself, finding the zone from the address.

### Patch Changes

- [#927](https://github.com/pithy-sh/pithy/pull/927) [`97d7e9e`](https://github.com/pithy-sh/pithy/commit/97d7e9e2a56891422255a61ece5def77c96cc1fb) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy dashboard connect` prints a link with the code already in it.
- Updated dependencies [[`5903449`](https://github.com/pithy-sh/pithy/commit/59034492338eabacb174ba022f30387ccbf342ee), [`d76c6c7`](https://github.com/pithy-sh/pithy/commit/d76c6c707813f114ffd6b51b7283401cfcfd3d85), [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7), [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7), [`46fa66b`](https://github.com/pithy-sh/pithy/commit/46fa66bebccd5992912f37a55e24b61e6b88923a)]:
  - @pithy-sh/email@0.9.0
  - @pithy-sh/core@0.17.0
  - @pithy-sh/cloudflare@0.10.0
  - @pithy-sh/secrets@0.6.5
  - @pithy-sh/turnstile@0.8.1

## 0.21.2

### Patch Changes

- [#916](https://github.com/pithy-sh/pithy/pull/916) [`af0c2d6`](https://github.com/pithy-sh/pithy/commit/af0c2d6b6756471612ae8b4c9ee992299f12102e) Thanks [@kingmesal](https://github.com/kingmesal)! - A null the CLI writes to a deployed database is stored as a null, not an empty string.
- Updated dependencies [[`af0c2d6`](https://github.com/pithy-sh/pithy/commit/af0c2d6b6756471612ae8b4c9ee992299f12102e)]:
  - @pithy-sh/cloudflare@0.9.2
  - @pithy-sh/core@0.16.1

## 0.21.1

### Patch Changes

- [#914](https://github.com/pithy-sh/pithy/pull/914) [`bdc24ee`](https://github.com/pithy-sh/pithy/commit/bdc24ee06d0612d44ddd568c4271cc1e0787f1eb) Thanks [@kingmesal](https://github.com/kingmesal)! - A bucket or KV namespace your own app declares now gets its permission on the CI token and the sign-in, so `pithy provision` can create it.
- Updated dependencies [[`bdc24ee`](https://github.com/pithy-sh/pithy/commit/bdc24ee06d0612d44ddd568c4271cc1e0787f1eb)]:
  - @pithy-sh/cloudflare@0.9.1

## 0.21.0

### Minor Changes

- [#910](https://github.com/pithy-sh/pithy/pull/910) [`6a5d5ef`](https://github.com/pithy-sh/pithy/commit/6a5d5ef729b693894e8cc09e298439364bb15cd9) Thanks [@kingmesal](https://github.com/kingmesal)! - The media and turnstile analytics reads name the permission their token is missing, so a dashboard can say which grant to add.

### Patch Changes

- Updated dependencies [[`6a5d5ef`](https://github.com/pithy-sh/pithy/commit/6a5d5ef729b693894e8cc09e298439364bb15cd9)]:
  - @pithy-sh/core@0.16.0
  - @pithy-sh/cloudflare@0.9.0
  - @pithy-sh/turnstile@0.8.0
  - @pithy-sh/email@0.8.2
  - @pithy-sh/secrets@0.6.4

## 0.20.0

### Minor Changes

- [#901](https://github.com/pithy-sh/pithy/pull/901) [`248bc58`](https://github.com/pithy-sh/pithy/commit/248bc587fef1e6e9edf64cf46431cd8c42397dd3) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy docs connect` and `pithy doctor` follow `CLAUDE_CONFIG_DIR` and `CODEX_HOME`, and `--config-dir` names a profile outright.

### Patch Changes

- Updated dependencies [[`248bc58`](https://github.com/pithy-sh/pithy/commit/248bc587fef1e6e9edf64cf46431cd8c42397dd3)]:
  - @pithy-sh/core@0.15.1

## 0.19.0

### Minor Changes

- [#898](https://github.com/pithy-sh/pithy/pull/898) [`95122de`](https://github.com/pithy-sh/pithy/commit/95122dee96200ae3c01dffa2d6959be63efe01a1) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy init --lint oxlint` scaffolds the kit's six lint safeguards as Oxlint rules, Biome projects get the same six, and the privacy gate reads either linter.

### Patch Changes

- Updated dependencies [[`95122de`](https://github.com/pithy-sh/pithy/commit/95122dee96200ae3c01dffa2d6959be63efe01a1)]:
  - @pithy-sh/core@0.15.0
  - @pithy-sh/cloudflare@0.8.1
  - @pithy-sh/email@0.8.1
  - @pithy-sh/secrets@0.6.3
  - @pithy-sh/turnstile@0.7.1

## 0.18.0

### Minor Changes

- [#836](https://github.com/pithy-sh/pithy/pull/836) [`d5d4f71`](https://github.com/pithy-sh/pithy/commit/d5d4f71cb31eb40d519d7498970c3b8b4d09c555) Thanks [@kingmesal](https://github.com/kingmesal)! - A management client can replay who could do what over time: every membership, connection and key change with its before and after, without reading events one at a time.

- [#863](https://github.com/pithy-sh/pithy/pull/863) [`a0330f0`](https://github.com/pithy-sh/pithy/commit/a0330f072bba28704301326f0b605e76a2fe6278) Thanks [@kingmesal](https://github.com/kingmesal)! - Your app can now expose an MCP endpoint of its own, so your users' agents reach exactly the routes their role allows — authorized as the person they act for, with nothing new to gate.

- [#854](https://github.com/pithy-sh/pithy/pull/854) [`aa818f4`](https://github.com/pithy-sh/pithy/commit/aa818f4aac8ef6df09a074ff14b7dfc839606694) Thanks [@kingmesal](https://github.com/kingmesal)! - Your audit trail is now tamper-evident: every event is chained to the one before it and checkpointed outside the database, and an export verifies offline with `pithy audit verify`.

- [#857](https://github.com/pithy-sh/pithy/pull/857) [`0eb6eab`](https://github.com/pithy-sh/pithy/commit/0eb6eab0df433d420cd95e0d27f0be4a6ec7c582) Thanks [@kingmesal](https://github.com/kingmesal)! - Ship your audit trail to Splunk, Datadog or any HTTPS endpoint as it is written, with each event's chain hash so the receiver can check nothing went missing.

- [#835](https://github.com/pithy-sh/pithy/pull/835) [`5009bd7`](https://github.com/pithy-sh/pithy/commit/5009bd788122893ecd60a49968c6bb73ab4d7257) Thanks [@kingmesal](https://github.com/kingmesal)! - A management client can see every sign-in link and code your app sent, whether it was used, expired or is still waiting, and the mail that carried it.

- [#853](https://github.com/pithy-sh/pithy/pull/853) [`24b1744`](https://github.com/pithy-sh/pithy/commit/24b17441d5dc9e75e123bf2da631aa8e657f1e0e) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy backup` dumps every D1 in an environment, skipping FTS5 indexes it can rebuild, in files that restore, and `pithy restore` brings them back into an empty database. Support search now uses FTS5 by default: run `pithy support provision` after upgrading.

- [#858](https://github.com/pithy-sh/pithy/pull/858) [`7a1664c`](https://github.com/pithy-sh/pithy/commit/7a1664c445e6f84fc5ab55c1b30c8ec2e73fe426) Thanks [@kingmesal](https://github.com/kingmesal)! - Record consent the way a regulator asks to see it, from a checkbox to a signed authorization with its exact document and expiry, for visitors and accounts alike, and email's tracking and marketing mail follow it automatically.

- [#855](https://github.com/pithy-sh/pithy/pull/855) [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy` now ships an MCP server, so an agent can administer your Pithy application through the same scoped, audited control-plane seam the dashboard uses, with its tools discovered from what your Worker composes, on your machine with its own key or in CI with no key at all.

- [#876](https://github.com/pithy-sh/pithy/pull/876) [`3a456ed`](https://github.com/pithy-sh/pithy/commit/3a456ed706627141ccfe270da09bcea0299e724d) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add mcp` composes the agent endpoint, and `pithy add --list` shows it.

- [#877](https://github.com/pithy-sh/pithy/pull/877) [`97f7306`](https://github.com/pithy-sh/pithy/commit/97f73068fe9db8f2507590ac7c4fe7ef6b9dd16d) Thanks [@kingmesal](https://github.com/kingmesal)! - Each tool `pithy mcp` serves says what it does: a read is marked read-only, and a charge, a delete or a credential change is marked destructive.

- [#869](https://github.com/pithy-sh/pithy/pull/869) [`a7dfe1c`](https://github.com/pithy-sh/pithy/commit/a7dfe1c18f4cec94ab3ee09be752f822b49ee047) Thanks [@kingmesal](https://github.com/kingmesal)! - Kit screens load data through `useRead` and run calls through `useAction` from `@pithy-sh/ui-core`, which `@pithy-sh/ui-react` re-exports for screens scaffolded before it, and a lint rule keeps raw `useEffect` out of kit code.

- [#852](https://github.com/pithy-sh/pithy/pull/852) [`a51af92`](https://github.com/pithy-sh/pithy/commit/a51af92658b7dd8e3d2c6ef503d1647118240c78) Thanks [@kingmesal](https://github.com/kingmesal)! - An unattended agent can now authenticate with its own workload identity instead of a stored key — register a trusted issuer and subject, and there is no private key to place, rotate or leak.

- [#878](https://github.com/pithy-sh/pithy/pull/878) [`81a5453`](https://github.com/pithy-sh/pithy/commit/81a5453a8f448c7894b631361bad15d11d0816ec) Thanks [@kingmesal](https://github.com/kingmesal)! - The Claude Code plugin knows both MCP paths: it asks whether your users should connect their agents and builds the tools, and a new `/operate` skill lets the session administer a deployed environment through `pithy mcp`, reads first.

- [#841](https://github.com/pithy-sh/pithy/pull/841) [`8c0081b`](https://github.com/pithy-sh/pithy/commit/8c0081be974673196052fadc7de1b455bb1bb523) Thanks [@kingmesal](https://github.com/kingmesal)! - Capabilities can declare presence rooms: anyone who can read a record sees who else has it open, and what they are doing, live, from your own Worker.

- [#864](https://github.com/pithy-sh/pithy/pull/864) [`6521c97`](https://github.com/pithy-sh/pithy/commit/6521c97975d328dd2fd023e0a378e934348ea4ce) Thanks [@kingmesal](https://github.com/kingmesal)! - Your record of processing activities, the GDPR Article 30 document, now comes from your Worker: every purpose, the data it uses, its legal basis, who receives it, and how long it's kept.

- [#879](https://github.com/pithy-sh/pithy/pull/879) [`3bf6b34`](https://github.com/pithy-sh/pithy/commit/3bf6b3483ee1f6cbf1b8e9cd96f57a557b336ca1) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy ui add react-native` gives an Expo app the kit's screens, session and checkout on iOS, Android and the web, from one codebase.

- [#862](https://github.com/pithy-sh/pithy/pull/862) [`10eb7b1`](https://github.com/pithy-sh/pithy/commit/10eb7b1d5e1c61efbce076a31abd3f77021d59a7) Thanks [@kingmesal](https://github.com/kingmesal)! - Declare how long everything is kept in one place (deleted accounts, the audit trail, each class of personal data), and place a legal hold that stops every purge touching it until it's released.

- [#855](https://github.com/pithy-sh/pithy/pull/855) [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45) Thanks [@kingmesal](https://github.com/kingmesal)! - Every control-plane scope now says what kind of operation it is, so a management client can cap what an agent is granted, and a management client or `pithy dashboard connections --principal` can find and revoke everything one person authorized.

- [#865](https://github.com/pithy-sh/pithy/pull/865) [`1fcd6fb`](https://github.com/pithy-sh/pithy/commit/1fcd6fbae42500854f325c230ae5ea5c71813728) Thanks [@kingmesal](https://github.com/kingmesal)! - Support search now matches meaning as well as words — keyword and semantic, ranked as one, off until you turn it on. Search has its own route, and the inbox list no longer takes `q`.

### Patch Changes

- [#889](https://github.com/pithy-sh/pithy/pull/889) [`da603f4`](https://github.com/pithy-sh/pithy/commit/da603f47a0a96c4c7b8eaba2528c95021e6f9cef) Thanks [@kingmesal](https://github.com/kingmesal)! - A React Native app's web build uses the Turnstile sitekey of the environment it is built for, and the consent screens follow a custom consent base path on the web and on a phone.

- [#839](https://github.com/pithy-sh/pithy/pull/839) [`26bf2fe`](https://github.com/pithy-sh/pithy/commit/26bf2fed4e26b6c76d60f6c506c41e64ecbf6e0b) Thanks [@kingmesal](https://github.com/kingmesal)! - A management client can now credit, debit, reverse an entry and release a hold on a ledger, behind its own scope, with an idempotency key, a required reason and an audit event on every write.

- [#844](https://github.com/pithy-sh/pithy/pull/844) [`6d21a56`](https://github.com/pithy-sh/pithy/commit/6d21a5653c1250a85f855a3862ca3ba86f7367cf) Thanks [@kingmesal](https://github.com/kingmesal)! - A management client can read a player's ratings and recalculate or reset one, with a reason and an audit event.

- [#885](https://github.com/pithy-sh/pithy/pull/885) [`05d02d4`](https://github.com/pithy-sh/pithy/commit/05d02d4ab3f4bc2c44bb8672a3ae404c8f570b36) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy ui` names the invitation screen the organization screens include.

- [#895](https://github.com/pithy-sh/pithy/pull/895) [`c81c509`](https://github.com/pithy-sh/pithy/commit/c81c50993111a288bb602f64311996edf47353c8) Thanks [@kingmesal](https://github.com/kingmesal)! - A new project's `.dev.vars.example` no longer tells you to put your Cloudflare token in the checkout. It points at `pithy cloudflare connect`.
  
  Security: The starter told every new project to put its bootstrap Cloudflare API token in `<root>/.dev.vars`, inside the checkout, where a package with a `files` list can pack it and nothing reads it.

- [#845](https://github.com/pithy-sh/pithy/pull/845) [`d26de8e`](https://github.com/pithy-sh/pithy/commit/d26de8e9f81a3ea90ee9284bff5c84d796677248) Thanks [@kingmesal](https://github.com/kingmesal)! - Assign a support thread to someone, filter the inbox by who owns it, and see who else has a thread open before you reply.

- [#888](https://github.com/pithy-sh/pithy/pull/888) [`acc2f74`](https://github.com/pithy-sh/pithy/commit/acc2f74bdb160ff16ed0edf0bfa1143893bd5f1a) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy vector provision` waits up to ten minutes for a metadata index to go live, not five, and a metadata index create that was retried after Cloudflare applied it no longer fails as a duplicate.
- Updated dependencies [[`a0330f0`](https://github.com/pithy-sh/pithy/commit/a0330f072bba28704301326f0b605e76a2fe6278), [`4308d78`](https://github.com/pithy-sh/pithy/commit/4308d78535533b02f25847f5fb46d1b84968605a), [`aa818f4`](https://github.com/pithy-sh/pithy/commit/aa818f4aac8ef6df09a074ff14b7dfc839606694), [`0eb6eab`](https://github.com/pithy-sh/pithy/commit/0eb6eab0df433d420cd95e0d27f0be4a6ec7c582), [`24b1744`](https://github.com/pithy-sh/pithy/commit/24b17441d5dc9e75e123bf2da631aa8e657f1e0e), [`b0bccd8`](https://github.com/pithy-sh/pithy/commit/b0bccd8fbfae8cc5750013341bc102f99afc57fa), [`7a1664c`](https://github.com/pithy-sh/pithy/commit/7a1664c445e6f84fc5ab55c1b30c8ec2e73fe426), [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45), [`204b5d5`](https://github.com/pithy-sh/pithy/commit/204b5d5a8f7a901a65a83eaecc6303196709fcdc), [`f04d818`](https://github.com/pithy-sh/pithy/commit/f04d818b2e498ddfc1b44eac707c51e7044634fb), [`da603f4`](https://github.com/pithy-sh/pithy/commit/da603f47a0a96c4c7b8eaba2528c95021e6f9cef), [`df62262`](https://github.com/pithy-sh/pithy/commit/df622624dac2ad6b004b9e0d429ff1e701db3902), [`feb73e7`](https://github.com/pithy-sh/pithy/commit/feb73e7a55abe40485a689b5904430821e56f0c3), [`26bf2fe`](https://github.com/pithy-sh/pithy/commit/26bf2fed4e26b6c76d60f6c506c41e64ecbf6e0b), [`3a456ed`](https://github.com/pithy-sh/pithy/commit/3a456ed706627141ccfe270da09bcea0299e724d), [`88a0ce9`](https://github.com/pithy-sh/pithy/commit/88a0ce99a5c9f01953ff94d03e3b9fd4ee3be12d), [`2ca1808`](https://github.com/pithy-sh/pithy/commit/2ca18087e6ceba9cd4cc922df79559f4643f139e), [`97f7306`](https://github.com/pithy-sh/pithy/commit/97f73068fe9db8f2507590ac7c4fe7ef6b9dd16d), [`a7dfe1c`](https://github.com/pithy-sh/pithy/commit/a7dfe1c18f4cec94ab3ee09be752f822b49ee047), [`a51af92`](https://github.com/pithy-sh/pithy/commit/a51af92658b7dd8e3d2c6ef503d1647118240c78), [`13f8764`](https://github.com/pithy-sh/pithy/commit/13f876492403babf162d46207503832d4f61fb59), [`8c0081b`](https://github.com/pithy-sh/pithy/commit/8c0081be974673196052fadc7de1b455bb1bb523), [`6521c97`](https://github.com/pithy-sh/pithy/commit/6521c97975d328dd2fd023e0a378e934348ea4ce), [`3bf6b34`](https://github.com/pithy-sh/pithy/commit/3bf6b3483ee1f6cbf1b8e9cd96f57a557b336ca1), [`10eb7b1`](https://github.com/pithy-sh/pithy/commit/10eb7b1d5e1c61efbce076a31abd3f77021d59a7), [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45), [`1fcd6fb`](https://github.com/pithy-sh/pithy/commit/1fcd6fbae42500854f325c230ae5ea5c71813728), [`acc2f74`](https://github.com/pithy-sh/pithy/commit/acc2f74bdb160ff16ed0edf0bfa1143893bd5f1a)]:
  - @pithy-sh/core@0.14.0
  - @pithy-sh/ui-react@0.6.0
  - @pithy-sh/cloudflare@0.8.0
  - @pithy-sh/email@0.8.0
  - @pithy-sh/secrets@0.6.2
  - @pithy-sh/turnstile@0.7.0
  - @pithy-sh/ui-react-native@0.1.0
  - @pithy-sh/ui-core@0.1.0

## 0.17.0

### Minor Changes

- [#808](https://github.com/pithy-sh/pithy/pull/808) [`b9d0453`](https://github.com/pithy-sh/pithy/commit/b9d0453e25c61d80eece0d8a08ac9d25c8bbadea) Thanks [@kingmesal](https://github.com/kingmesal)! - Delete a user the way you meant to: soft with a 30-day window and a restore, or hard when you mean it. Users can delete their own account, every capability erases its own rows, and an export answers an access request before any of it happens.

- [#809](https://github.com/pithy-sh/pithy/pull/809) [`4ea8960`](https://github.com/pithy-sh/pithy/commit/4ea8960e54418748aea3ac5864ec61c7573ce4a3) Thanks [@kingmesal](https://github.com/kingmesal)! - Suspend, reinstate or delete an organization, with the same window and restore a user gets. A member of other organizations keeps those: the suspended one simply stops being theirs.

- [#807](https://github.com/pithy-sh/pithy/pull/807) [`afe98cc`](https://github.com/pithy-sh/pithy/commit/afe98cc0686356fe7b5267cbc39ca452df0242b6) Thanks [@kingmesal](https://github.com/kingmesal)! - Administer a membership from the control plane: add or remove a member, change a role, force ownership when the owner is gone, fix an invitation, and hold a seat limit. Every one takes a reason and lands in the trail.

### Patch Changes

- Updated dependencies [[`b9d0453`](https://github.com/pithy-sh/pithy/commit/b9d0453e25c61d80eece0d8a08ac9d25c8bbadea), [`4ea8960`](https://github.com/pithy-sh/pithy/commit/4ea8960e54418748aea3ac5864ec61c7573ce4a3), [`afe98cc`](https://github.com/pithy-sh/pithy/commit/afe98cc0686356fe7b5267cbc39ca452df0242b6), [`b576f58`](https://github.com/pithy-sh/pithy/commit/b576f58fcda3962faeae75ec04ec37f8c1947f41)]:
  - @pithy-sh/core@0.13.0
  - @pithy-sh/email@0.7.0
  - @pithy-sh/ui-react@0.5.0
  - @pithy-sh/cloudflare@0.7.1
  - @pithy-sh/secrets@0.6.1
  - @pithy-sh/turnstile@0.6.1

## 0.16.0

### Minor Changes

- [#800](https://github.com/pithy-sh/pithy/pull/800) [`69b84a8`](https://github.com/pithy-sh/pithy/commit/69b84a8d9b9016969ff317825e398a739fb525c3) Thanks [@kingmesal](https://github.com/kingmesal)! - An account can be suspended or deleted, and the kit enforces it: two error codes a client can render, scoped control-plane grants, a recorded history, and the screens and mail to match.

- [#804](https://github.com/pithy-sh/pithy/pull/804) [`2ec361e`](https://github.com/pithy-sh/pithy/commit/2ec361e9ab36d3f9a2907e0d5ca14d78914e3d3b) Thanks [@kingmesal](https://github.com/kingmesal)! - Mark a field `encrypted()` and it rests in D1 as an AES-256-GCM envelope bound to its row, findable by an optional blind index, and re-sealed onto each new key version by the nightly rotator, which retires the old one once nothing needs it.

- [#803](https://github.com/pithy-sh/pithy/pull/803) [`fc57559`](https://github.com/pithy-sh/pithy/commit/fc5755924da66f7b01c818084d21ff91ae10602c) Thanks [@kingmesal](https://github.com/kingmesal)! - Mark a field `pii`, `phi`, `secret`, or `pci` and it can no longer reach a log, an audit record, or an error detail — the call stops compiling, and `redact` gives you the masked view instead. Declare your classes with `pithy privacy enable` and `console` closes, deploys refuse to ship past it, and your control plane reports exactly which schemas and fields hold what — derived from the running code, so unmarking a field is a change leadership can see. `pithy privacy scan` suggests what to mark. It never decides for you.

### Patch Changes

- Updated dependencies [[`69b84a8`](https://github.com/pithy-sh/pithy/commit/69b84a8d9b9016969ff317825e398a739fb525c3), [`2ec361e`](https://github.com/pithy-sh/pithy/commit/2ec361e9ab36d3f9a2907e0d5ca14d78914e3d3b), [`1b2b263`](https://github.com/pithy-sh/pithy/commit/1b2b2631fecd61533f1a668631131444de3700fc), [`fc57559`](https://github.com/pithy-sh/pithy/commit/fc5755924da66f7b01c818084d21ff91ae10602c)]:
  - @pithy-sh/core@0.12.0
  - @pithy-sh/email@0.6.0
  - @pithy-sh/ui-react@0.4.0
  - @pithy-sh/secrets@0.6.0
  - @pithy-sh/cloudflare@0.7.0
  - @pithy-sh/turnstile@0.6.0

## 0.15.0

### Minor Changes

- [#790](https://github.com/pithy-sh/pithy/pull/790) [`27d8d53`](https://github.com/pithy-sh/pithy/commit/27d8d5376b755f91496df325815f3239716e4de7) Thanks [@kingmesal](https://github.com/kingmesal)! - An app gives its own customers real git repositories, backed by Cloudflare Artifacts — owned by a person or an organization, read in the Worker or cloned over the wire, with short-lived tokens the kit mints against a grant you control.

- [#778](https://github.com/pithy-sh/pithy/pull/778) [`68bc375`](https://github.com/pithy-sh/pithy/commit/68bc3754d340acfd495fb8bd28466c27fd5ed1ba) Thanks [@kingmesal](https://github.com/kingmesal)! - Server-authoritative writes work. Supply `resolveScopes` and the leaderboard, rating and ledger gates finally have something to check — they have refused every caller since they shipped. Reach the seam over a service binding and there is no credential to steal; over mTLS and the edge refuses a caller without a certificate; anywhere else with a short-lived token bound to your own origin.

- [#771](https://github.com/pithy-sh/pithy/pull/771) [`5a8fc16`](https://github.com/pithy-sh/pithy/commit/5a8fc166fdfdc0c8a7b157a9b7f76fab2fcee7e6) Thanks [@kingmesal](https://github.com/kingmesal)! - A connection now records who authorized it, what kind of client it is, and what it is for — so an audit trail can answer whose agent took an action, not just which key.

- [#770](https://github.com/pithy-sh/pithy/pull/770) [`dcb2d74`](https://github.com/pithy-sh/pithy/commit/dcb2d74b58a0ec7a6ca706b2608839d10d686862) Thanks [@kingmesal](https://github.com/kingmesal)! - Media assets and stored objects now carry an owner, an organization and a visibility — private, organization or public — so a file is seen only by the people it is meant for, private media is delivered through signed URLs, usage rolls up per user or per team, duplicate detection stays inside the tenant, and an erasure reaches a subject's files. **Breaking:** existing media records become private and system-owned; the `kv` media record store is removed; storage's `defaultVisibility` is now `visibility.default`, and a config still naming the old key is refused; and a public file read from outside its organization, or anonymously, no longer names its `ownerId`.
  
  Security: Four exposures, all live before this. Media's own routes checked only that a caller was signed in, so any user of an application could list, read and delete every other user's media in every organization, and every media delivery URL worked for anyone who held it. Duplicate detection was account-wide with no scope at all, so one tenant could ask whether another held a given file and a near-duplicate scan compared across every tenant's images. No read could be organization-scoped, so a per-user total summed across organizations and disclosed — by a figure that would not reconcile — that a user held an account in another organization. And nothing owned a media record, so a purge or a data-subject export could not enumerate a subject's files: an erasure would report success and leave them behind.

- [#774](https://github.com/pithy-sh/pithy/pull/774) [`6978c6d`](https://github.com/pithy-sh/pithy/commit/6978c6d10dc231a6f0b9fe114902433bc209f031) Thanks [@kingmesal](https://github.com/kingmesal)! - Media now reports what was actually served — images delivered and minutes of video watched, per asset — read from Cloudflare's own analytics and joined to the assets you already have. A deployed application now holds one Cloudflare API token, `runtime`, minted with exactly what its capabilities call. **Breaking:** the secrets manager's own token and media's hand-made Images and Stream token are replaced by it; mint `runtime`, deploy, then revoke the old ones.
  
  Security: No exposure is fixed, and one is widened. A deployed application holds one minted token in place of two or three, one of which an operator built by hand with whatever permissions they picked, and its R2 bundles no longer carry the bootstrap token. That is fewer credentials, not less privilege per Worker: `runtime` is the union of every composed capability's `runtimePermissions`, and every Worker it is bound into holds all of it. With secrets composed, the internet-facing app Worker and the media host now hold Secrets Store Write over the account's flat store, production's master key included; before, only the manager did. The owner accepted that design. `docs/TOKENS.md` states it. A feature's Workers bind no runtime token, so branch code never holds it.

- [#781](https://github.com/pithy-sh/pithy/pull/781) [`8b9c185`](https://github.com/pithy-sh/pithy/commit/8b9c185a6a9ca6f4a0cbfcdb89632cd0091fc65e) Thanks [@kingmesal](https://github.com/kingmesal)! - Name your tiers and say what they buy. Declare each entitlement once — display name, numbered quotas, boolean features — and read an allowance with `quota()` without knowing which plan the caller is on. Shade any number for one customer from the control plane without taking them off their plan, with a reason on the record and a ceiling you set, or grant one subject the whole product with `unrestricted`, which keeps meaning everything as you add more. The kit counts and refuses what it already stores: emails, bytes, media. Or bill by a count your code owns — payments reports it to the store each period, or each day at its peak, and never tries to count your members for you.

- [#772](https://github.com/pithy-sh/pithy/pull/772) [`1c9c17d`](https://github.com/pithy-sh/pithy/commit/1c9c17d41cb1661cb86b5ad392bad70f5d786caf) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy completion` gives bash, zsh, fish and PowerShell tab completion for every command, flag and the values the project knows: environments, capabilities, Workers and features.

- [#769](https://github.com/pithy-sh/pithy/pull/769) [`fc5ccac`](https://github.com/pithy-sh/pithy/commit/fc5ccac1e8d19689216c8b97db9624bd0e5b6203) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy setup` makes a fresh clone ready to develop: it installs, mints the local secrets, migrates and seeds dev, and allocates the checkout's ports. Dev only, and it never needs a Cloudflare account.

- [#783](https://github.com/pithy-sh/pithy/pull/783) [`61a99b9`](https://github.com/pithy-sh/pithy/commit/61a99b9457abaf150a4b0603b1ce597d1a72f489) Thanks [@kingmesal](https://github.com/kingmesal)! - A secret that declares how often it rotates now rotates on that schedule, and retires its old version only once nothing still needs it.

- [#780](https://github.com/pithy-sh/pithy/pull/780) [`e75c46c`](https://github.com/pithy-sh/pithy/commit/e75c46c5cea94b8f9175a68b5027324ba89a8155) Thanks [@kingmesal](https://github.com/kingmesal)! - Declare your own secrets table. Typed owner columns, the same encryption, the same rotation — and offboarding a tenant is one call.

- [#767](https://github.com/pithy-sh/pithy/pull/767) [`1f6517f`](https://github.com/pithy-sh/pithy/commit/1f6517f82c431a61edbe05c46ebb2397fd529dd6) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy token forget` drops a minted token's local copy once CI has it, leaving the token live.

- [#775](https://github.com/pithy-sh/pithy/pull/775) [`1fd60e4`](https://github.com/pithy-sh/pithy/commit/1fd60e43b8dc6947e1e12551981924725894f303) Thanks [@kingmesal](https://github.com/kingmesal)! - Turnstile is now readable over the control plane: which widget guards which environment, whether it is a real one or a test key, and how challenges are going.

- [#779](https://github.com/pithy-sh/pithy/pull/779) [`30c0c5a`](https://github.com/pithy-sh/pithy/commit/30c0c5ab52e89c535f4dd92d64a66320850480b8) Thanks [@kingmesal](https://github.com/kingmesal)! - An app declares the Cloudflare bindings it needs — Hyperdrive, Browser Rendering, Images, Analytics Engine, Queues and more — and the kit writes them, provisions what it owns, and carries them into every environment, features included.
  
  Security: `pithy feature destroy` runs headlessly in CI against a branch anyone can push, and its manifest is repository content. Each entry is trusted for its name alone: the id deleted is the account's answer for that name, so a crafted entry cannot reach production's queue, database or namespace by id.

- [#782](https://github.com/pithy-sh/pithy/pull/782) [`e79ccba`](https://github.com/pithy-sh/pithy/commit/e79ccbab8a85dc3b51d0ffd13a082563aa548c9b) Thanks [@kingmesal](https://github.com/kingmesal)! - An app can bind to any other Worker in its project, kit Workers included. `pithy worker bind --from --to` writes it, refuses a loop, and every environment resolves it.

### Patch Changes

- [#792](https://github.com/pithy-sh/pithy/pull/792) [`e7f84b3`](https://github.com/pithy-sh/pithy/commit/e7f84b35d35c2cab5fbd9429e23bbf9ca6fd3bf7) Thanks [@kingmesal](https://github.com/kingmesal)! - Deprovisioning email, secrets, support, storage, media or testers now deletes the Workflows it provisioned instead of leaving them in the account.

- [#794](https://github.com/pithy-sh/pithy/pull/794) [`3ea13e1`](https://github.com/pithy-sh/pithy/commit/3ea13e1e68847460586aa68ecaf908b48cf1545e) Thanks [@kingmesal](https://github.com/kingmesal)! - Under a Cloudflare profile, Pithy reads the Secrets Store id and R2 keys from that profile's own file, never from `cloudflare.json`, and `pithy cloudflare connect` records the store id for you.

- [#795](https://github.com/pithy-sh/pithy/pull/795) [`66c1a56`](https://github.com/pithy-sh/pithy/commit/66c1a561041a7417a9621273f40d529269ee94ac) Thanks [@kingmesal](https://github.com/kingmesal)! - A missing R2 key pair now points you at the account config, where Pithy reads it, rather than at `.dev.vars`, where it never looked.
- Updated dependencies [[`27d8d53`](https://github.com/pithy-sh/pithy/commit/27d8d5376b755f91496df325815f3239716e4de7), [`68bc375`](https://github.com/pithy-sh/pithy/commit/68bc3754d340acfd495fb8bd28466c27fd5ed1ba), [`5a8fc16`](https://github.com/pithy-sh/pithy/commit/5a8fc166fdfdc0c8a7b157a9b7f76fab2fcee7e6), [`e7f84b3`](https://github.com/pithy-sh/pithy/commit/e7f84b35d35c2cab5fbd9429e23bbf9ca6fd3bf7), [`dcb2d74`](https://github.com/pithy-sh/pithy/commit/dcb2d74b58a0ec7a6ca706b2608839d10d686862), [`f0a13c6`](https://github.com/pithy-sh/pithy/commit/f0a13c65956bf8f58e91c7751362bbcd5c57db04), [`6978c6d`](https://github.com/pithy-sh/pithy/commit/6978c6d10dc231a6f0b9fe114902433bc209f031), [`8b9c185`](https://github.com/pithy-sh/pithy/commit/8b9c185a6a9ca6f4a0cbfcdb89632cd0091fc65e), [`1c9c17d`](https://github.com/pithy-sh/pithy/commit/1c9c17d41cb1661cb86b5ad392bad70f5d786caf), [`fc5ccac`](https://github.com/pithy-sh/pithy/commit/fc5ccac1e8d19689216c8b97db9624bd0e5b6203), [`ae158a1`](https://github.com/pithy-sh/pithy/commit/ae158a1e3103577de9f9e3fb55d7727b4851ef54), [`61a99b9`](https://github.com/pithy-sh/pithy/commit/61a99b9457abaf150a4b0603b1ce597d1a72f489), [`e75c46c`](https://github.com/pithy-sh/pithy/commit/e75c46c5cea94b8f9175a68b5027324ba89a8155), [`1f6517f`](https://github.com/pithy-sh/pithy/commit/1f6517f82c431a61edbe05c46ebb2397fd529dd6), [`1fd60e4`](https://github.com/pithy-sh/pithy/commit/1fd60e43b8dc6947e1e12551981924725894f303), [`30c0c5a`](https://github.com/pithy-sh/pithy/commit/30c0c5ab52e89c535f4dd92d64a66320850480b8), [`e79ccba`](https://github.com/pithy-sh/pithy/commit/e79ccbab8a85dc3b51d0ffd13a082563aa548c9b)]:
  - @pithy-sh/cloudflare@0.6.0
  - @pithy-sh/core@0.11.0
  - @pithy-sh/email@0.5.0
  - @pithy-sh/secrets@0.5.0
  - @pithy-sh/ui-react@0.3.3
  - @pithy-sh/turnstile@0.5.0

## 0.14.2

### Patch Changes

- [`f6e2a82`](https://github.com/pithy-sh/pithy/commit/f6e2a827531a9859ed0017e1b12dbea11fb00e20) Thanks [@kingmesal](https://github.com/kingmesal)! - The `pithy` Claude Code plugin's README lists every place its skills send anything, what each receives, and that each waits for your yes.

## 0.14.1

### Patch Changes

- [`c5a6d57`](https://github.com/pithy-sh/pithy/commit/c5a6d57c1c6d1eb0d767e254af4579723b6b7375) Thanks [@kingmesal](https://github.com/kingmesal)! - The `pithy` and `pithy-games` Claude Code plugins carry an icon and pass Anthropic's directory checks: the model and effort settings are free text, and the skills that use them leave a mistyped value out.

## 0.14.0

### Minor Changes

- [#696](https://github.com/pithy-sh/pithy/pull/696) [`831e3f4`](https://github.com/pithy-sh/pithy/commit/831e3f4cf5e336094bf8f24ef74506bfda5f0282) Thanks [@kingmesal](https://github.com/kingmesal)! - Every `pithy migrate` run now belongs to a group — named with `--group`, or stamped with the time it ran — and `--rollback --group <value>` reverses exactly that group rather than one migration at a time. **`pithy migrate --rollback` without a group no longer reverses anything**: it names the group on top and the command that would reverse it.

- [#714](https://github.com/pithy-sh/pithy/pull/714) [`2bcc71a`](https://github.com/pithy-sh/pithy/commit/2bcc71a229e96536a734e9db12ea901d58abbbc4) Thanks [@kingmesal](https://github.com/kingmesal)! - The kit is built and tested on Bun 1.4.2. Running Pithy under Bun now takes 1.4 or later; Node is unchanged.
  
  An import that will not resolve now gets one remedy from every surface — `pithy.config.ts`, a capability loader, and the vite plugin alike — and is told to install only when installing can help. A bare import of an installed package with no entry there — an `exports` map with no `"."`, or none an import can use — is told so, by the package's name, rather than to install it. One whose `package.json` names an entry that is not on disk is told the package is unbuilt or its install is broken, and to rebuild or reinstall that package. So is a deep import its `exports` pattern maps to a file that is not there — every deep import of an unbuilt `@pithy-sh/*` package — shown as it was written on every runtime, never as a `dist` path; a mistyped path that only matches the pattern in a built package is told to correct the import. A package whose code contradicts its `"type"` is named as the package that will not load, rather than the config being told it threw or does not parse. The vite plugin reads Vite's own wording for both, so a config importing `@pithy-sh/core` or an unbuilt package is no longer told the config threw. `@pithy-sh/core/src/error/unresolved` is the one classifier (`unresolvedImport`, `packageLoadFailure`, `nodeModulesProbe`, `packageEntryProbe`, `exportedTarget`, `importingPackage`); `packageEntryProbe` now answers the package's manifest and what is on disk beside it, rather than a declared entry, and `@pithy-sh/core/src/naming/packageName` the one `packageOf`. `unresolvedKind` and `unresolvedSpecifier` are gone from `@pithy-sh/core/src/error/cause`, and `importingPackage` moved to `unresolved`.
  
  Workers AI runs again from outside a Worker. `runModel` posts to `/ai/run/@cf/...` with the model's slashes intact, and refuses a malformed model name before sending anything. A D1 query over REST is sent once and never retried, so a slow `CREATE TABLE` no longer fails as `table already exists`. The CLI hands wrangler the Worker's directory as `--cwd`, so `pithy deploy` works in a project that runs wrangler through `npx`.
  
  An at-rest rotation whose first read-back misses waits and tries again, instead of failing. On Cloudflare a `WorkflowStep` is an RPC stub, and `classifiedSteps().sleep` asked it for a method named `call`. It calls the step's own `sleep` now. Support classification calls the AI binding the same way. `pithy vector provision` waits up to five minutes for a metadata index, and calls it live only after three reads in a row list it under its own name and type. Ten seconds and one read were not enough: Vectorize took 97s on one run and more than 120s on the next.

- [#740](https://github.com/pithy-sh/pithy/pull/740) [`2a4e096`](https://github.com/pithy-sh/pithy/commit/2a4e0960fc4d6417f12de30a6b8fe6b7920d16c7) Thanks [@kingmesal](https://github.com/kingmesal)! - Pithy can be built on by an agent team. `/plugin install pithy@pithy` adds one to Claude Code, a server, a web client, a mobile client and a runner, each on the model you choose, and when it finds something the kit cannot do, it files the issue. Every route now has a published OpenAPI contract, so a client in any language calls Pithy the same way.

- [#761](https://github.com/pithy-sh/pithy/pull/761) [`9ccb06d`](https://github.com/pithy-sh/pithy/commit/9ccb06d2ccb546ead2cc386dc6d9b5e7bec6a159) Thanks [@kingmesal](https://github.com/kingmesal)! - Sign in to Cloudflare in your browser and Pithy mints its own credentials — scoped to exactly the capabilities your project composes, bound to the directory you ran it in, and recorded against you rather than a token's name.
  
  Security: The bootstrap token is over-privileged by construction: the delegation rule forces it to hold the union of every permission it will ever mint, so an adopter's first act is creating the most powerful credential they will ever hold — thirty-five permission groups in this project — by hand, from a documentation table, before they know which of it they need. A session scoped to the capabilities a project actually composes, minting narrow tokens from there, removes that credential from the setup path entirely.

- [#690](https://github.com/pithy-sh/pithy/pull/690) [`66013a7`](https://github.com/pithy-sh/pithy/commit/66013a78768f06ec65485e5d86ead1ba3d122a31) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy dev logs` reads a dev session back by worker and by time, from a JSONL log that now lives outside the checkout.
  
  A session log that cannot be opened is one line and nothing more — the session runs on, unlogged. `--follow` resumes from the bytes the backlog read, so no record falls between the two halves of the stream.

- [#742](https://github.com/pithy-sh/pithy/pull/742) [`c91dfae`](https://github.com/pithy-sh/pithy/commit/c91dfae2a3674835e5f222ac34f32d8976371fef) Thanks [@kingmesal](https://github.com/kingmesal)! - `/plugin install pithy-games@pithy` adds a game team on top: game design, a Unity client, and playtests with simulated players. Every socket now has a message schema and a version, and a game declares its own actions and views, so a client in any engine plays the same way.

- [#758](https://github.com/pithy-sh/pithy/pull/758) [`ecc7a83`](https://github.com/pithy-sh/pithy/commit/ecc7a83f7a1242aff05f3d0ba2b24ccbf5140798) Thanks [@kingmesal](https://github.com/kingmesal)! - The `pithy` plugin now ships with you: it provisions, migrates and deploys staging and prod when you say so, then connects the dashboard. `pithy deploy` suggests `pithy dashboard connect` for an environment that has none.

- [#695](https://github.com/pithy-sh/pithy/pull/695) [`f5c87c6`](https://github.com/pithy-sh/pithy/commit/f5c87c664b3eff55d620a0fea9ffba9e892db77c) Thanks [@kingmesal](https://github.com/kingmesal)! - The support full-text index is now maintained by database triggers rather than by hand at every write path — re-run `pithy support provision` after upgrading, and `pithy doctor` will name any project that has not.
  
  Two things are new to adopters. The durability contract inverts: a trigger runs inside the message's own statement, so a failed index write now aborts the message write where it used to log a warning and carry on. And `pithy doctor` gains a `Support search:` block, which reports a provisioned `pithy_support_search` with no triggers as drift, per environment, and says so explicitly when it was offline or had no credentials rather than reading clean.
  
  `indexMessage` and `reindexThread` are retained and exported. Nothing public is removed.

- [#710](https://github.com/pithy-sh/pithy/pull/710) [`c9606a3`](https://github.com/pithy-sh/pithy/commit/c9606a3bfbc2924a2530470e6676547ffabd8669) Thanks [@kingmesal](https://github.com/kingmesal)! - The CLI is built for agents now. It never prompts when told not to, describes every command with `pithy schema`, exits with a code that says what to do next, and plans before it changes anything. Failures exit 2 to 5 by kind, so test for non-zero, not 1.

### Patch Changes

- [#737](https://github.com/pithy-sh/pithy/pull/737) [`39c69aa`](https://github.com/pithy-sh/pithy/commit/39c69aa71c37d18e688d6438d51bc98551c6bbdb) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy alias` asks PowerShell where its profile is, so `p.` works with OneDrive-redirected Documents and with `pwsh` on macOS and Linux.

- [#706](https://github.com/pithy-sh/pithy/pull/706) [`2dec8b1`](https://github.com/pithy-sh/pithy/commit/2dec8b1dfa9b4ef7759941ed0a8a54834846c35b) Thanks [@Brak101](https://github.com/Brak101)! - `pithy alias` installs the `p.` alias into both PowerShell profiles on Windows, so 5.1 sessions get it too.

- [#689](https://github.com/pithy-sh/pithy/pull/689) [`1363cfd`](https://github.com/pithy-sh/pithy/commit/1363cfd67991bd84a3415ac5ec97980e5a24bbdc) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy worker list` and `pithy dev` now say when autostart answers were recorded for a checkout that has since moved, instead of quietly starting every worker.

- [#699](https://github.com/pithy-sh/pithy/pull/699) [`8649712`](https://github.com/pithy-sh/pithy/commit/864971261c290b6e64520d017152784228b04f43) Thanks [@Brak101](https://github.com/Brak101)! - `pithy add`, `pithy worker add`, and `pithy feature create` now install with the project's package manager on Windows, and `pithy dev`, `pithy deploy` and every wrangler call spawn through the same resolution.

- [#686](https://github.com/pithy-sh/pithy/pull/686) [`1b3454a`](https://github.com/pithy-sh/pithy/commit/1b3454ac72700392b6a471c2981ad36a6a201a49) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy deploy --json` now reports the Worker's address rather than, on occasion, a link to wrangler's telemetry documentation.
  
  The scrape took the last URL anywhere in wrangler's stdout, under a comment asserting that the last one is the deployed one. It is not: `wrangler deploy` prints a telemetry notice after the deploy summary, once per wrangler version per machine and only where telemetry is enabled, and that notice's documentation link was reported as the Worker's public address — in the machine-readable output a script or an agent reads. The address now comes from wrangler's own `Deployed <name> triggers` block, and only from a target that is an address, so a custom domain is reported as the host it answers on and a cron, a queue or a workflow trigger is reported as nothing at all. Finding no address stays an ordinary outcome, as it always was. A confidently wrong one was the bug.

- [#687](https://github.com/pithy-sh/pithy/pull/687) [`cde7615`](https://github.com/pithy-sh/pithy/commit/cde7615a2e1137773e77fd19d67f8701c0f69184) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy dev` now keeps reporting which worker it is waiting for after a restart, instead of falling silent once the session has been ready one time.

- [#744](https://github.com/pithy-sh/pithy/pull/744) [`d327115`](https://github.com/pithy-sh/pithy/commit/d3271157152ee5fb43159af984c024aa6436f626) Thanks [@Brak101](https://github.com/Brak101)! - Resizing the window while `pithy dev` runs no longer stacks stale roster headers on the screen. During a drag ink's resize repaint is muted and the roster is erased on every event; the clock tick and output committed mid-drag still paint, into a screen the erases keep clean. Once the size has held for 150 ms the roster is drawn once, at the final width, and a drag that crossed more than one size rebuilds the visible screen under it: your output above the roster is restated in place at the new width — counted in rows (a 150-column line is three rows at 60, the roster's own lines are one row each) — and each restated line runs through the same ANSI sanitizer ink applies to text on the normal path, so colors and hyperlinks survive and a worker's stray erase or cursor move never reaches the terminal. Lines that had scrolled up keep their single copy in scrollback; a repaint racing ConPTY's reflow can leave at most three copies of a visible-tail line, the bound the Windows suite pins. The rebuild's erase covers the visible screen, so the first drag in a fresh terminal erases the shell output on screen above `pithy dev`'s first line; it does not return to scrollback.

- [#704](https://github.com/pithy-sh/pithy/pull/704) [`6927677`](https://github.com/pithy-sh/pithy/commit/6927677baf50addb038015c7ea3ea131c3f72157) Thanks [@Brak101](https://github.com/Brak101)! - `pithy dev` stops its Workers on Windows, so no `workerd` keeps a port after the session.

- [#750](https://github.com/pithy-sh/pithy/pull/750) [`7807ecb`](https://github.com/pithy-sh/pithy/commit/7807ecb63b01a35c1cbc4023572620a4f0b2c7f1) Thanks [@kingmesal](https://github.com/kingmesal)! - A command that runs only on your machine no longer refuses over Cloudflare credentials for another account.

- [#751](https://github.com/pithy-sh/pithy/pull/751) [`ef14ad9`](https://github.com/pithy-sh/pithy/commit/ef14ad993fb17154601905b8a49c318c6abd358d) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy dev` runs the same workerd as wrangler and the test pool, so a new project installs one runtime, not two.

- [#692](https://github.com/pithy-sh/pithy/pull/692) [`63dab50`](https://github.com/pithy-sh/pithy/commit/63dab50808d8a18a75bc281e4867e3c78b446bfb) Thanks [@kingmesal](https://github.com/kingmesal)! - A custom domain in `pithy.config.ts` is held to the same rule as every other hostname the kit reads.
  
  `WorkerDomain` handed the hostname pattern to a regex of its own, so `pithy.config.ts` accepted two things `pithy seed --host` refused for the same string: a punycode `xn--` label, and a name over the 253-character DNS limit. A declaration that validated before may now be refused.
  
  A refused declaration stops the command and names the field. Every reader throws — `pithy deploy`, `pithy env`, `pithy doctor`, `pithy worker sync`, `pithy seed`, the token minter and the capability provisioners — rather than resolving some other address through a route the adopter did not declare. An invalid domain is a config error, and the remedy is the field.
  
  The refusal names the rule it broke. For an internationalized domain it names Cloudflare Workers as the source of the limit, because that is whose limit it is: a Worker Custom Domain on one is refused outright, so an address no Worker can answer on is better refused where it is written. `docs/ACCEPTED-LIMITS.md` carries the evidence and the condition that would lift it.

- [#705](https://github.com/pithy-sh/pithy/pull/705) [`1649328`](https://github.com/pithy-sh/pithy/commit/16493288c66aa420c075c3b194bebf253413c6d1) Thanks [@Brak101](https://github.com/Brak101)! - The stale dev-port sweep finds its port holders on Windows, so a crashed session no longer blocks the next `pithy dev`.

- [#716](https://github.com/pithy-sh/pithy/pull/716) [`add483b`](https://github.com/pithy-sh/pithy/commit/add483bca549b18ff370f69c7b4308e4fd725727) Thanks [@kingmesal](https://github.com/kingmesal)! - Every command an error or a report names now runs as written, and every `provision --json` ends in one outcome.
  
  One builder, checked against the CLI's own command catalog, spells every `pithy` command an error, a report or a `fix` names: it names the Worker by its `apps/` directory, carries `--with-prerequisites` and the `--set` an option with no default needs, keeps the flags and values a rerun was given — `--json` included, and a caller's value shell-quoted exactly as it was passed, never refused as a placeholder — and never hands over a destructive or production command as a `fix` — that is said as a person's decision instead. A project with no Worker is told to create one first rather than handed a `pithy add` it would refuse.
  
  `pithy secrets provision` provisions every environment, production included, so it is never a `fix` either. `pithy doctor --json` gives `secretBindings.missing[].fix` as `null` for a value the kit composes, and `provision --json` carries `pendingSecretsRemedy` as that decision rather than as a command to run.
  
  `email`, `media`, `payments`, `storage`, `support` and `testers` `provision --json` now end in one outcome. A run that provisioned no environment writes only its error line, on stderr, and exits 3. Stdout is empty, where it used to carry a report. A run that went ahead writes only its report, and the report now carries `exitCode`. A script that read the report after an all-skipped run reads the error line instead.
- Updated dependencies [[`831e3f4`](https://github.com/pithy-sh/pithy/commit/831e3f4cf5e336094bf8f24ef74506bfda5f0282), [`2bcc71a`](https://github.com/pithy-sh/pithy/commit/2bcc71a229e96536a734e9db12ea901d58abbbc4), [`2a4e096`](https://github.com/pithy-sh/pithy/commit/2a4e0960fc4d6417f12de30a6b8fe6b7920d16c7), [`9ccb06d`](https://github.com/pithy-sh/pithy/commit/9ccb06d2ccb546ead2cc386dc6d9b5e7bec6a159), [`63dab50`](https://github.com/pithy-sh/pithy/commit/63dab50808d8a18a75bc281e4867e3c78b446bfb), [`c91dfae`](https://github.com/pithy-sh/pithy/commit/c91dfae2a3674835e5f222ac34f32d8976371fef), [`c08a026`](https://github.com/pithy-sh/pithy/commit/c08a0266b40d7f37e12960faa1fcb50196249d4d), [`add483b`](https://github.com/pithy-sh/pithy/commit/add483bca549b18ff370f69c7b4308e4fd725727), [`c9606a3`](https://github.com/pithy-sh/pithy/commit/c9606a3bfbc2924a2530470e6676547ffabd8669)]:
  - @pithy-sh/core@0.10.0
  - @pithy-sh/cloudflare@0.5.0
  - @pithy-sh/secrets@0.4.0
  - @pithy-sh/email@0.4.0
  - @pithy-sh/ui-react@0.3.2
  - @pithy-sh/turnstile@0.4.3

## 0.13.1

### Patch Changes

- [#679](https://github.com/pithy-sh/pithy/pull/679) [`773aa6b`](https://github.com/pithy-sh/pithy/commit/773aa6b56ff9b8c7ce9b5bdb557864f129bd3421) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy deploy` now gives a new version up to a minute to reach the declared domain, so a deploy that worked is no longer reported as a mismatch four seconds after the upload.

## 0.13.0

### Minor Changes

- [#669](https://github.com/pithy-sh/pithy/pull/669) [`5a9588d`](https://github.com/pithy-sh/pithy/commit/5a9588db35a3c9bcb023f0065cec268238794f9a) Thanks [@kingmesal](https://github.com/kingmesal)! - Every user your seed creates now has a dev login. Press `l` in `pithy dev` and pick who to be.
  
  `pithy seed` minted one claim. `logs/dev-login.json` held a single login, named by a per-machine `dev.json`, and `l` opened a browser as that one user. The seed creates more users than that, and every one of them is somebody you might need to be: to see what a second member sees, to check a screen that renders differently for the account that owns a row, to reproduce what a tester hit. Being any of them meant reseeding first or minting a claim by hand — slow enough that people stop doing it, so the screens only one user can reach stop getting looked at.
  
  The artifact is now a record keyed by `userId`, with one entry per seeded auth user. The source is the seeded rows, so an adopter's own seed set yields an adopter's own users, however many that is; the canonical cast is only what `seed.includeExamples` adds to them.
  
  `l` scales with how many there are. One identity opens straight away, exactly as before. Two to nine are numbered and one keypress picks. Ten or more get a filterable prompt, because there is no tenth digit to bind. Expiry applies per entry, so a stale claim drops one name out of the picker and leaves the rest working — where it used to be the only claim and took the feature down with it.
  
  `pithy dev --json` gains an `identities` array: `userId`, `email` and `expiresAt` per entry, and **no claim, ever**. That is the surface a script selects against; signing in stays the browser's half.
  
  **Minting N claims costs nothing a single claim did not.** A claim is a signature over a user id and an expiry — no extra seeded rows, a few hundred bytes each. The three properties that made one acceptable are what make many acceptable, and all three still hold: `logs/` is gitignored by the starter template, the artifact is written `0600`, and a symlink at the target is refused rather than followed.
  
  `dev.json` keeps its job as the per-machine opt-in, and the `user` key is what carries it — not the file's existence. That file has other tenants: `pithy dev` writes bootstrap `.dev.vars` values into it, with no `user` and no interest in signing anybody in, so treating its presence as consent would mint a live claim for every seeded user on a machine where nobody asked for a dev login. With the key there, everybody gets a claim and the named user is offered first. A name this run does not seed still fails, listing the users it does.
  
  **Nothing migrates.** The single-entry file this replaces has strings where an entry belongs, so it does not parse, and every reader already answers "no dev login" to a file that does not. The banner stays quiet until the next `pithy seed`, which is the whole plan for an artifact that is gitignored and regenerated.

- [#676](https://github.com/pithy-sh/pithy/pull/676) [`c40be1e`](https://github.com/pithy-sh/pithy/commit/c40be1ed93e7624740c54f55ea7443e1b2469ec8) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy dev` now pins a live worker roster beneath its output — each worker's state, port and timing, with keys to restart, open, sign into or show the logs of one, and a row for the workers this branch has parked. Worker output is hidden until asked for, and a worker that fails reveals itself. `l` reads the seeded identities as it is pressed and offers them in a picker, so a `pithy seed` run mid-session is picked up.

- [#672](https://github.com/pithy-sh/pithy/pull/672) [`fc3b4f7`](https://github.com/pithy-sh/pithy/commit/fc3b4f7a86d43d7fb243cee06c2e063846e87cf7) Thanks [@kingmesal](https://github.com/kingmesal)! - `--json` now pretty-prints when a person is reading it and stays one compact line everywhere else.
  
  The flag that makes the CLI agent-drivable was the same flag that made it unreadable to the person who typed it. `pithy doctor --json` at a terminal returned a single unbroken line, and reading it meant piping through `jq`.
  
  It is decided the way color already is, first match wins: `PITHY_JSON=compact` or `PITHY_JSON=pretty`, then `--pretty` / `--no-pretty`, then `isTTY` on the stream being written. The variable comes first because a TTY is not a reliable "a person is reading this" signal — agent harnesses, tmux-backed runners and some CI images allocate a PTY, and one variable settles a whole session rather than every invocation in it. An unrecognized value is refused, naming the two it takes: a typo reverting to the default is indistinguishable from the variable working.
  
  **A piped, redirected or captured run is byte-identical to before.** Every output round-trips through `JSON.parse` to the same value either way.
  
  **`pithy dev` is not reshaped.** Its `--json` stdout is a stream — one object per line for the life of a session, which is the only rule a consumer reading it line by line can apply. Those records stay compact and uncolored at a terminal exactly as they are in a pipe. Every other command writes one document, where the trailing newline is a terminator rather than a separator and indenting cannot break a framing that is not there.
  
  **Each stream answers for its own reader.** The payload reads `process.stdout.isTTY` and the `{ "error": … }` line reads `process.stderr.isTTY`, so `pithy doctor --json > out.json` at a terminal writes a parseable payload to the file and prints a readable error to the screen.
  
  Pretty means two-space indent and restrained syntax color — dim punctuation, cyan literals, plain keys and strings. It routes through the existing color seam, so `NO_COLOR` or a pipe leaves valid indented JSON with no escape byte in it. A stream that is not a terminal is never colored even when it is indented, so `pithy doctor --json --pretty 2> err.txt` writes a parseable error into the file while the screen keeps its color; `FORCE_COLOR` overrides that. Saffron is not spent on structure.
  
  `--pretty` and `--no-pretty` are global flags, declared once beside `--help` and `--version` and published in the docs catalog. Both the bare and the `=true` / `=false` spellings are read; a value that is neither is refused, as is either flag without `--json`, since it formats that line and nothing else.

### Patch Changes

- [#664](https://github.com/pithy-sh/pithy/pull/664) [`53b2ec9`](https://github.com/pithy-sh/pithy/commit/53b2ec9cd66f7c54d7d3df82d18c9d41d6cb70f1) Thanks [@kingmesal](https://github.com/kingmesal)! - `isPublicHostname` decides punycode itself, so `pithy seed --host` answers the same on Node 22 and Node 24.
  
  `seedHostOrigin` validated a host by handing it to `new URL` and treating a throw as the answer. That covered two different questions at once. One is canonical spelling — the parser reads `127.1`, `0177.0.0.1`, `0x7f.0.0.1` and `2130706433` all as `127.0.0.1`, which is what stops loopback arriving in a spelling no pattern here would recognize. The other is whether an `xn--` label is valid punycode, and that one was never ours; it was the parser's, borrowed.
  
  Node 24.20.0 stopped lending it. That release bumped Ada from 3.4.4 to 4.0.0 — ICU unchanged at 78.3, so this is the URL parser and not the IDNA tables — and Ada 4 no longer rejects a malformed A-label. `new URL("http://xn--a.test")` throws on Node 22.23.3 and on Node 24.19.0, and returns a URL on Node 24.20.0. So `pithy seed --host xn--a.test` was refused or accepted according to which Node the adopter had installed, from one command, with nothing in the repository having changed.
  
  A rule borrowed from a parser changes underneath you, so this one is stated where it can be read: `isPublicHostname` refuses any label beginning `xn--`, on every runtime. Whole labels, so `myxn--a.test` is the ordinary name it looks like.
  
  **Every A-label is refused, well-formed or not.** Telling a good one from a bad one is UTS-46, which needs IDNA mapping tables `@pithy-sh/core` is not carrying into a Worker to check a hostname — and `HOSTNAME_PATTERN` is ASCII-only, so a Unicode domain never reached this function to begin with. What closes is the hand-encoded spelling. Internationalized domains are a feature with a specification behind them, not a side effect of which parser shipped.
  
  The parser is still asked the question it is good at. A host is taken only in the spelling `new URL` gives back, and a host no parser will take is still refused — the `catch` is for that, not for punycode.
  
  The Node 24 leg of CI is a gate and stays one. Its comment claimed otherwise while `test-node` sat in the `ci` job's `needs`, which is how this was caught at all: the nightly on `main` runs both versions, the pull request runs the floor, and a kit that answers differently on two LTS runtimes is broken whichever one is nominally supported.
- Updated dependencies [[`5a9588d`](https://github.com/pithy-sh/pithy/commit/5a9588db35a3c9bcb023f0065cec268238794f9a), [`53b2ec9`](https://github.com/pithy-sh/pithy/commit/53b2ec9cd66f7c54d7d3df82d18c9d41d6cb70f1)]:
  - @pithy-sh/core@0.9.0
  - @pithy-sh/cloudflare@0.4.2
  - @pithy-sh/email@0.3.11
  - @pithy-sh/secrets@0.3.2
  - @pithy-sh/turnstile@0.4.2

## 0.12.0

### Minor Changes

- [#661](https://github.com/pithy-sh/pithy/pull/661) [`b9c624f`](https://github.com/pithy-sh/pithy/commit/b9c624fa227f23dbc97545a03544ef1af5bba182) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy feature destroy --branch <name>` names the feature, so a merged pull request can tear its own environment down.
  
  Teardown inferred the feature from `git rev-parse --abbrev-ref HEAD`, which is the one thing the caller that most needs it does not have. On `pull_request: closed` the branch is already deleted and `refs/pull/<n>/head` checks out detached, so `--abbrev-ref` answers `HEAD` and the command refused with `Not on a feature branch (HEAD).` A feature deployment provisioned from a branch therefore outlived the branch: every merged PR left its Workers, databases, store entries and Workflows on the account until somebody recreated the worktree by hand. The same shape as [#637](https://github.com/pithy-sh/pithy/issues/637) — the only command that frees a thing could not be reached once the thing it needed was gone.
  
  The pipeline was holding the answer the whole time. `github.event.pull_request.head.ref` is `feature/112-bootstrap`, and it survives the branch's deletion because the event payload is a snapshot.
  
  `--branch` takes that string and parses it with **the same `parseFeatureBranch` the inferred path uses** — one parser, so the two cannot come to disagree about what a feature is called, and one refusal table, so they cannot disagree about saying a name is not one either. A malformed name is refused before the project config is opened, let alone before anything is deleted. Only the issue and the slug come from the flag: the **project** still comes from the checkout's own `pithy.config.ts`, which is the first segment of every resource name teardown recomputes, so the flag names a feature *of this project* and cannot reach another's. With no `--branch` the checkout's branch decides, exactly as before. `provision` and `create` are unchanged; teardown is the only half with a caller that cannot stand inside the worktree.
  
  **The local half is now a truthful no-op rather than a claim.** `portsFreed` was the literal `true` — a statement about a registry nobody had read — and a runner holds no port block and no worktree at all, both being machine-local. `freePortBlock` answers whether a block was actually there, the report carries that answer, and a run with nothing local to do says `No port block and no worktree here. Nothing local to tear down.` and exits 0 having done the remote half. The same change makes the failure [#435](https://github.com/pithy-sh/pithy/issues/435) describes visible from the report: a free that no-ops under the wrong registry key no longer reports success over a block that leaks for the life of the machine.
  
  One more thing `--branch` does not do: remove the wrong `.dev.config.json`. That file is a *worktree's* port claim, and under `--branch` the working directory belongs to some other branch — a runner's checkout, or a developer's main — so teardown looks for the feature's own worktree instead, and finds nothing on a runner.
  
  **An adversarial review found that the flag corrected only the name, and that is fixed here too.** A feature's record is two things and both live in *its* worktree: `.pithy-feature.json`, which lists what provisioning actually created by id, and the branch's own `apps/<name>/pithy.config.ts`, whose bindings every recomputed name comes from. Both were still read from the checkout the command ran in, so a resource provisioned for a binding the current config no longer declares survived a run that printed `Done.` — exactly the "leaks while reporting success" this command spends a paragraph forbidding. Teardown now reads both from the feature's own worktree when this machine has it. When it does not — the runner — the manifest is unreachable, and that is *reported*: `manifestRead: false` and `manifestPath` in `--json`, `No feature manifest at <path>.` followed by `Deleted by recomputed name alone; anything only it recorded is still there.` on stdout. The config still comes from the checkout there, which is sound exactly when the workflow checked out `refs/pull/<n>/head`; `docs/commands/feature.md` states that as the rule a pipeline has to follow.
  
  Three smaller things from the same review. The "nothing local to tear down" sentence read `portsFreed` and `worktreePruned` and ignored `branchDeleted`, so it was printed over a run that had just deleted a branch — it reads all three now, and a deleted branch gets a sentence of its own. The refusal over a manifest belonging to another feature said "Delete `.pithy-feature.json` and re-run", which orphans everything that feature provisioned; it names the feature the file belongs to, offers `--branch` as the way to tear it down, and says to keep the file. And "Teardown stopped there. The rest is still in the account" is printed only after something actually went.
  
  **`feature/012-x` and `feature/12-x` are one feature everywhere now.** `canonicalIssue` has settled that for resource names since [#643](https://github.com/pithy-sh/pithy/issues/643) — they would otherwise collide on the rate-limit namespaces every feature shares — but the branch never went through it, so teardown's remote half addressed feature 12 while its local half looked for a `feature/012-x` registry key and a `.worktrees/012-x` directory. `parseFeatureBranch` canonicalises, `feature create` canonicalises `--issue`, and the report publishes the canonical `branch` it acted on. A branch carrying more than `MAX_ISSUE_DIGITS` digits is refused at the parse rather than several account lookups later.
  
  ---
  
  **A prepared seed set may use the secrets the same run just minted — `context.mintedThisRun`.**
  
  `pithy provision` creates a random value for every `cf-secrets-store` secret the registry declares mintable, writes it into the account's Secrets Store, and lets it go. Nothing reads an entry back: the store is write-only from the CLI. Provisioning then migrates and seeds **in the same process**, so the stretch between that write and the seed is the only time the value exists anywhere the toolchain can see it. A fixture that has to *seal* at creation time — a row holding a private key encrypted under the environment's key-encryption secret — could not, so the environment came up needing a manual step that nothing could perform afterwards, the value being unrecoverable by design.
  
  The value now travels to that one step, on the context `origin` already travels, under a name that cannot be misread as the environment's: `mintedThisRun(name)`. In memory, one process, one run — never read from disk, never persisted, never across environments. Synchronous, because it cannot fetch.
  
  **[#159](https://github.com/pithy-sh/pithy/issues/159) is untouched, and that is the point of the second name.** `context.secret` answers *what the environment holds* and refuses outside `dev`, absolutely; this answers the strictly narrower *did this run create one, a moment ago*. A set asking here for a secret this run did not mint gets `undefined` wherever it runs, and asking `secret` for the very name this run minted is still refused outside `dev`. Every existing [#159](https://github.com/pithy-sh/pithy/issues/159) test passes unchanged.
  
  **An empty channel is an answer.** A re-run mints nothing, because absence is checked before anything is generated, so every name is `undefined` and nothing throws. So is a standalone `pithy seed`, in any environment: it mints nothing, so it offers nothing. The commands that can honestly offer it are `pithy provision --feature`, which always seeds, and `pithy provision --env <environment> --seed` — the two that mint and seed in one process — and the docs say so.
  
  No minted value reaches a log, a report line, `--json`, an artifact or an error message. That is asserted end to end with the real binary against a stubbed Cloudflare: a prepared set receives the value on the first run and an empty channel on the second, while the `--json` payload carries `minted: true` and no value.
  
  ---
  
  **Three corrections from a review of the two commits above, and the `@pithy-sh/core` bump that belongs with them.**
  
  **A value the store did not take is never recorded, reported or audited.** `create` answers `created`, `present` or `unconfirmed`, and only the first means this run's value is the one the Worker will read. The feature's minter discarded that answer, so a run that lost a race — its `exists` said absent, another run wrote in the window — recorded and reported a value nothing holds. A prepared set sealing a row under it writes a row nothing can ever open, on a run that exits 0 saying it minted, with no way to detect it afterwards because nothing can read the entry back. `MintDestination` is create-if-absent now and carries the outcome out; both provisioning paths hand the store through rather than adapting it to a plain overwrite; `secretsStoreBindings` reports `minted` only for a create that happened; and the audit event is emitted only then, because a trail saying a key was generated on a run that generated none is a trail an operator would act on.
  
  **A feature created with a padded `--issue` still tears down.** Canonicalising the branch is right for every name a feature composes and, on its own, a regression for the local half: `pithy feature create --issue 012` filed `.worktrees/012-x`, a `feature/012-x` branch and a `feature/012-x` port key, and looking only under `12-x` leaves all three while the run prints "Nothing local to tear down". The spelling actually read or given travels beside the canonical issue, and the local half tries canonical first and that spelling second — worktree, branch and port key alike, from both entry points. Nothing created after this change reaches the second attempt.
  
  **`manifestRead` means a manifest was read, not that one could have been.** It was first written to answer "the directory exists" — which a bare `.worktrees/<issue>-<slug>` left behind by an earlier teardown satisfies while holding no record at all. So a teardown that deleted by recomputed name alone reported that it had consulted the record, and the sentence saying otherwise was suppressed in exactly the state it exists for. It comes from `readManifest` now, and the sentence reads `Deleted by recomputed name alone; anything only it recorded is still there.`
  
  `@pithy-sh/core` is a minor because `SeedPrepareContext` gained `mintedThisRun`, a required member the seed docs tell a set to call.

### Patch Changes

- [#659](https://github.com/pithy-sh/pithy/pull/659) [`3278499`](https://github.com/pithy-sh/pithy/commit/3278499af77064e6af41d05178aeedd1f1672e9f) Thanks [@kingmesal](https://github.com/kingmesal)! - `runUpdateNotifier` hands back its own completion, so the work it starts can be waited for.
  
  It returned `void`. The only thing a caller could observe was the registry fetch — the job's *first* side effect — while its last durable step is the state write that follows: `writeState` → `writeFileAtomic`, which creates `state.json.<hex>.tmp` beside the target and renames it. `notify.test.ts` waited on the fetch and returned, and its own teardown then removed the directory the write was still working in. `rm(dir, { recursive: true, force: true })` does readdir, unlink, rmdir, and a temp file created after that readdir snapshot fails the rmdir with `ENOTEMPTY` — which `force` does not swallow, because `force` swallows `ENOENT`. Fifteen of fifteen passed idle; one in twenty-five failed under load, and one of those stopped the first attempt at the 0.11.0 release in the gates. A test that fails a release at random is worse than a test that fails.
  
  The promise resolves when the job is over, succeeded or thrown, and never rejects — so `bin.ts` still drops it and the notifier is still fire-and-forget, scheduled through `setImmediate`, silent on every failure, and incapable of delaying a command. Nothing about what an adopter sees changes. What changes is that the write is now something a caller can wait for, and the test waits for it rather than for the first thing it could see.
  
  It does not make an abrupt exit safe and is not meant to. A `.tmp` left in the config directory by a signal, an OOM kill or a `process.exit` is what `writeFileAtomic`'s stale-sibling sweep is for; a promise nobody can await is not.
- Updated dependencies [[`b9c624f`](https://github.com/pithy-sh/pithy/commit/b9c624fa227f23dbc97545a03544ef1af5bba182)]:
  - @pithy-sh/core@0.8.0
  - @pithy-sh/cloudflare@0.4.1
  - @pithy-sh/email@0.3.10
  - @pithy-sh/secrets@0.3.1
  - @pithy-sh/turnstile@0.4.1

## 0.11.1

### Patch Changes

- [#657](https://github.com/pithy-sh/pithy/pull/657) [`2fa6d65`](https://github.com/pithy-sh/pithy/commit/2fa6d659c87298db4de20afe0e5abf08c081b784) Thanks [@kingmesal](https://github.com/kingmesal)! - A feature deployment signs people in on Cloudflare's always-pass test keys, with nothing to provision and no adopter edit.
  
  `POST /auth/sign-in/magic-link` on a branch deployment answered `500 {"code":"turnstile/config","message":"Turnstile is not configured."}`, and so did every other protected route. Two halves of one cause. The sitekey lookup was a closed object of `dev`, `staging` and `prod`, so a feature build read `undefined` and the client projection returned `{ enabled: false }` — no widget rendered. And nothing had ever written the widget *secret* for a branch: `pithy turnstile provision` writes dev's secrets file and staging's and prod's stores, while `pithy provision --feature` creates the branch's own store empty, because a widget secret is obtained from Cloudflare rather than minted. There was no edit that would have fixed it either: a feature's config and store are generated per branch, and nobody owns them.
  
  A feature deployment is ephemeral and holds no real users, so the pair it wants is the pair dev already wires. `TurnstileSitekeys` now carries an optional `feature` key, and a build left with none resolves Cloudflare's documented always-pass sitekey for the widget's mode; the gate resolves the matching always-pass secret the same way when the store holds none. Both are defaults rather than writes, so `pithy turnstile provision` still writes exactly `dev`, `staging` and `prod` and a project scaffolded before this key existed provisions unchanged. State `feature` to run a real widget on a branch, or `""` to render none. `dev`, `staging` and `prod` resolve what they state and nothing else, and an environment that merely looks like a feature's — a declared `live`, a `preview`, `features` — still renders nothing and still refuses: `feature` is the one stanza name a branch's provisioning writes and `DeclaredEnvironments` refuses, so it cannot be an adopter's environment.
  
  The gate accepts a test key's verdict in a feature as it does in dev — Cloudflare's own `metadata.result_with_testing_key`, and the action-less answer that flag comes with — and refuses one in `prod` or an unstamped Worker exactly as before. `middleware.workers.test.ts` proves the defaulted secret against live siteverify, which is the only thing that can say the string is genuinely Cloudflare's, and `turnstileBundle.test.ts` runs a real `vite build` for a feature and reads the sitekey out of the bundle.
  
  **A gate with no widget secret now names what is missing and which environment it is missing for.** `Turnstile is not configured.` was true of every environment at once, and an operator holding it had to find out which by elimination. The refusal reads `The humanity check has no widget secret for the prod environment.` — the environment in `message`, because that is the field the HTTP codec lets across; the secret's registry name, the reader's own failure and `pithy turnstile provision` in `detail` and `action`, which stay in the Worker. It is still `turnstile/config`, still fails closed, and the selection refusals a route earns for itself — which widget this route gates, and the pair that needs a `mode` — are untouched.
  
  `pithy doctor` no longer reports a feature build as an environment no sitekey can reach, because it is not one any more; a `feature: ""` an adopter wrote is reported as the blank sitekey it is. `pithy turnstile provision` says a feature is covered by the same pair and needs nothing, and its `--json` `environmentsWithoutSitekeys` names only declared environments beyond the four.
- Updated dependencies [[`2fa6d65`](https://github.com/pithy-sh/pithy/commit/2fa6d659c87298db4de20afe0e5abf08c081b784)]:
  - @pithy-sh/turnstile@0.4.0

## 0.11.0

### Minor Changes

- [#655](https://github.com/pithy-sh/pithy/pull/655) [`6e466d7`](https://github.com/pithy-sh/pithy/commit/6e466d78afb06d121ff6fad3c2dec984ae9a171b) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy docs connect` wires the Pithy documentation server into your AI coding agent. Ten clients, three config formats, one command.
  
  Getting an agent onto `pithy.sh/mcp` was ten different manual steps. Claude Code reads `.mcp.json`, Cursor reads `.cursor/mcp.json`, VS Code keys its servers under `servers` rather than `mcpServers`, Zed calls them `context_servers`, Codex wants TOML, Goose and Continue want YAML, and Claude Desktop's path depends on the operating system. The adopter had to know which file, in which place, in which format, under which key, for the tool they happen to run.
  
  `pithy docs connect` detects what is installed and writes the entry. `pithy docs disconnect` takes it back out. `pithy docs status` says which clients are wired and where. All three are flag-driven, `--json`-capable and idempotent — a second run reports `unchanged` and writes no bytes.
  
  **Everything that differs between clients is a row in one table**, so the eleventh tool is a row and not a branch: the detection path, the project and user files per operating system, the format, the root key, the entry shape, and whether the client runs MCP OAuth itself. Nine of them do, and are handed the URL alone. Claude Desktop's config file takes stdio servers only, so that row — and only that row — is written through `npx -y mcp-remote`, which runs the same flow. The registry is the one place that distinction is recorded.
  
  **It merges, and it refuses on doubt.** Each writer sets one key under one root key and leaves every other byte alone: your Playwright server, your Linear server, your comments, and in `~/.claude.json` the session state Claude Code keeps beside its servers. A document Pithy cannot read with confidence is never rewritten — the command names the file, prints the snippet to add by hand, and says nothing was written. An entry pointing somewhere else is corrected, and the run says `updated` rather than `added`.
  
  **Scope is asked, never assumed.** A project file is committed and gives the docs to everyone on the repository; a user file follows you into every project you open. An interactive run asks; a run with nobody to ask is refused unless `--scope` says which. A client with only one configuration takes it either way.
  
  `--print` emits the snippet for any client without touching the filesystem, including one not in the table, so an unrecognized tool is a copy-paste rather than a dead end.
  
  `pithy init` offers the connection after scaffolding when clients are detected, and `pithy doctor` lists any detected client that cannot read the docs, with the command that connects each.
  
  Nothing written carries a credential and no code path reads one. The server runs OAuth 2.1 with dynamic client registration, so the flow belongs to the client or to `mcp-remote`, which caches its own token under `~/.mcp-auth`.

- [#649](https://github.com/pithy-sh/pithy/pull/649) [`aa8b18a`](https://github.com/pithy-sh/pithy/commit/aa8b18a99f9cb17486d34880e83c9b874f6c202d) Thanks [@kingmesal](https://github.com/kingmesal)! - Scheduled master-key rotation now proves each write landed before anything depends on it, so a rotation can no longer leave an environment's stored secrets undecryptable.
  
  The rotation writes the master-key envelope to Cloudflare Secrets Store over REST, and every consumer reads it back through the `SECRETS_ENCRYPTION_KEYS` binding. Nothing reconciled the two. A write addressed anywhere the binding does not read returned success, every row was re-encrypted under a key the binding had never received, and the store became unreadable at the next request with no error raised at the time. `putSecret` upserts, so a misaddressed write did not even fail — it created a second entry beside the real one and answered 200.
  
  The order is the fix. A pass now publishes the new key under the **old** pointer, reads it back through the binding, and only then re-encrypts; the pointer advances after every row already uses it, and is read back again. A read-back that never shows the write aborts the pass — before a single row has been touched, when nothing has been lost. Waiting is expected rather than exceptional: each read-back is a bounded poll that sleeps between separate durable steps, so the wait is journalled and survives the instance being evicted mid-wait. Everything else retries for as long as Cloudflare takes. Measured against a real Secrets Store, a binding reflects a REST write in about 1.3 to 1.5 seconds, against a budget of a minute.
  
  Retiring an old key is deferred a full generation. The version a pass supersedes is exactly the one a row that failed to re-encrypt is still sitting on, and the pass that created the successor is the worst moment to discover that.
  
  `CloudflareSecretsStoreManager` gains an edit-only write that refuses to create, so a name that is not already in the store is a loud failure rather than a silent second entry. Every write may carry a non-secret stamp naming the pass that made it, which is the only thing about a value Cloudflare will show over REST.
  
  Two at-rest passes can no longer overlap. Each of two concurrent passes confirmed its own write, and the loser's promoted write deleted the key every row was by then sealed under — a second, independent path to the same outage.
  
  A Cloudflare 5xx or 429 now retries where it previously ended the pass; a 401 or 403 still stops it, so a revoked token fails rather than looping.
  
  `pithy secrets verify` reports whether every stored row still decrypts, which key versions are in use, and any store entry no name this project composes accounts for. The capability also reports the last rotation's outcome on its manifest, so a pass that correctly aborts is visible the same day rather than whenever the cadence next elapses.
  
  Security: a scheduled master-key rotation could persist a key the Worker never reads and re-encrypt every stored secret under it, leaving an environment's secrets undecryptable with no error raised.

### Patch Changes

- [#653](https://github.com/pithy-sh/pithy/pull/653) [`b11d67b`](https://github.com/pithy-sh/pithy/commit/b11d67b4fe97ef0808ee031fcff7f92608370a4c) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy token mint ci-system` now scopes the CI token to the zones the project's declared domains sit in, so a CI deploy of a custom domain works.
  
  It could not. `pithy deploy --env staging` of a Worker with a declared domain ends in `POST /zones/<zone>/workers/routes`, and the permission catalog's only zone entry was `zone:read`. The minted token had no group that could attach a route, so the deploy failed with `No access to the specified resource` — the one credential the kit tells an adopter to put in CI could not deploy any environment with a domain.
  
  The group is zone-scoped, and a minted token's resources are account-scoped, so the account resource alone grants it nothing. The token now carries a **second** policy: Workers Routes Write on exactly the zones the project's `domains` name, never account-wide, never every zone on the account, and never a group that can alter a zone. The zones resolve against the account at mint time, by name, from the declaration — and a zone the account does not hold **fails the mint**, naming the domain and the zone, rather than minting a credential that passes every local check and fails in CI.
  
  A project that declares no domain mints exactly what it minted before, and makes no extra call to do it.
  
  **`pithy token rotate` is the re-scope, and the tooling now says so.** A token that predates a permission — the zone route grant above, or a capability composed since — is replaced by rotate: a new token with the profile's current policies, stored, then the old one deleted. `pithy token mint` rolls the value on the same token and leaves its policies exactly as they were. `pithy token list` and the docs name rotate; naming mint would be a command that changes nothing.
  
  `ensureManagerToken` is unaffected: a mint that never touches policies is the behavior the secrets manager's runtime credential already wanted, so it needs no path of its own.
  
  A mint over a `disabled` or `expired` token now says so, in the human output and in `--json`, instead of writing a real value for a dead credential and printing `Done.`
  
  `pithy token list` now reports whether a live CI token carries the zones this environment needs, and names the remedy. A token's own policies are the record: reading the token record needs a grant these least-privilege tokens deliberately lack, so the account's token list is the only place the answer exists. Coverage is read from the policy's **permission group, its resources and its effect together** — a zone-scoped read on the right zone is not a route grant, and an explicit `deny` naming the route group is the opposite of one — across both the flat and the nested-in-account resource forms Cloudflare writes. A zone the token names nowhere is decisively uncovered whatever its groups say; only a zone that *is* named can be unknowable. A zone or group lookup that fails reports `unknown` rather than taking the listing down.
  
  A grant missing because a standing `tokens.overrides` removes it reads as its own state, and the notice names the override instead of a command — rotate honors the override too, so printing it would be a loop that never ends. A `disabled` or `expired` token reads as its own state as well: Cloudflare refuses it whatever it is scoped to, and calling that `scoped` tells an operator their next deploy will work.
  
  An explicit `--permission`, or a `tokens.overrides` entry, now means exactly what it says: the route policy rides with the profile's default permission set and is not added to a credential somebody narrowed by hand.
  
  A zone that cannot be scoped fails the mint in all three of its ways, not one: absent from the account, duplicated on it, or not yet active. And a 403 on a mint carrying a zone policy now names the grant the caller must itself hold, since Cloudflare only lets a token create a token whose permissions it has — telling an operator to grant "Account API Tokens Write" when they already have it is the least useful true sentence available.
  
  A live-account suite mints both shapes — the token as it was and the token as it is — and points each at the two calls a declared-domain deploy makes: the zone route read and write, and `PUT /accounts/<id>/workers/domains`. That second call is addressed to an account path and still needs the **zone's** `Workers Routes Write`, per Cloudflare's [Workers roles and permissions](https://developers.cloudflare.com/workers/authorization/workers/) — so the old shape is asserted refused on both. Its teardown runs unconditionally, finds what it deletes, polls through a list that has not caught up, and names on stderr anything it could not delete or could not confirm gone. Gated on the new `workers-route-zone` fixture.

- [#654](https://github.com/pithy-sh/pithy/pull/654) [`d2bb2e2`](https://github.com/pithy-sh/pithy/commit/d2bb2e2885d5e7d9f7b3bf8117951bfeaf333f9a) Thanks [@kingmesal](https://github.com/kingmesal)! - A feature deployment now binds the Workflows and Durable Objects the app declares, so it serves a request instead of answering 500.
  
  `pithy provision --feature` derived a feature name for every kit host's Workflow and nothing at all for the ones the adopter declares in their own `pithy.config.ts`, whose classes are exported by their own Worker. Staging and prod carry theirs — `pithy worker sync` writes them into the tracked `wrangler.jsonc` — and a feature's stanza is regenerated from that file on every run with every binding array emptied, so the branch deployed with no `workflows` entry for its own jobs. Every route answered `Missing required bindings: workflow:…`, `/health` included.
  
  The names come from the same derivation `pithy worker sync` plans a declared environment's table with, handed the provisioning scope rather than an environment string, so a feature's table and staging's cannot come to mean different things by "the app's own". Nothing about a declared environment's stanza changes: that file is `pithy worker sync`'s to write and is reviewed in a pull request.
  
  Durable Object namespaces were lost the same way, and hand-written `services` entries with them. A class in the Worker's own `main` is carried into the feature's stanza; one in another Worker of the same project — and a `service` naming that same Worker — is retargeted at the feature's copy of it. One naming a script this project does not deploy is **stripped**, and the run says which: a feature that bound it would read and write inside a live Worker somebody else owns, and an absent binding fails loudly on the first request where a shared one corrupts quietly. A `script_name` resolves against deploy names only, never an `apps/<name>` directory, and two Workers deploying under one name is refused rather than resolved to either.
  
  A feature's stanza now states its own cron schedule, including an empty one. `triggers` is a key wrangler inherits, so a stanza that said nothing ran whatever the top level's schedule was. A schedule the adopter wrote into a tracked `env.feature` is theirs and is left exactly as written.
  
  A `send_email` binding the top level declares is carried into a **feature's** stanza. Nothing in the CLI would ever have written one back — `email` is neither a written nor a provisioned binding kind — so an emptied one failed at the first send as `undefined`. A declared environment's first stanza still gets none: the entry carries a routing decision, and seeding `env.prod` from the top level would put the address on a developer's laptop into production.
  
  A job declared with no `className` **and no `optional`** is refused before a feature run creates anything, naming the job and the fix. It was refused by the stanza writer, after every database, namespace, bucket and store entry already existed, and every re-run refused in the same place. A class-less job that declares itself optional is the case `WorkflowSpec.className` sanctions — a job whose host config is hand-maintained — and is left out of the derived table rather than refused.
  
  A feature's slug budget now counts the app's own Workflow names. It read only capabilities owning a kit Worker, so a branch whose slug fitted every kit name and not the app's was accepted and then refused at provision time, after the resources it had already created.
- Updated dependencies [[`b11d67b`](https://github.com/pithy-sh/pithy/commit/b11d67b4fe97ef0808ee031fcff7f92608370a4c), [`aa8b18a`](https://github.com/pithy-sh/pithy/commit/aa8b18a99f9cb17486d34880e83c9b874f6c202d)]:
  - @pithy-sh/cloudflare@0.4.0
  - @pithy-sh/secrets@0.3.0
  - @pithy-sh/email@0.3.9
  - @pithy-sh/turnstile@0.3.2

## 0.10.1

### Patch Changes

- [#646](https://github.com/pithy-sh/pithy/pull/646) [`f730971`](https://github.com/pithy-sh/pithy/commit/f7309714305292d57244b93a33487e5f776c29d5) Thanks [@kingmesal](https://github.com/kingmesal)! - A project that composes payments without the ledger can deploy its payments host. `@pithy-sh/payments` reached the ledger with `import("@pithy-sh/ledger/src/ledger")` inside a `try`, which is optional at runtime and required at bundle time: wrangler's esbuild resolves a literal specifier whether or not the branch holding it ever runs, so every such project failed with `Could not resolve "@pithy-sh/ledger/src/ledger"`. Payments now names the ledger nowhere. `ledger()` carries its surface as `ledgerPeer`, `payments()`'s `compose` hook finds it among the composed capabilities, and a catalog with a `grants.ledger` clause credits exactly as before. A composed ledger too old to carry the surface is refused at assembly. The ledger stays an optional peer.
  
  Every other optional kit peer is reached the same way. Multiplayer finds the ledger and the leaderboard, matchmaking finds auth and rating, support finds auth and payments, and testers finds auth, each through its `compose` hook, off the `ledgerPeer`, `leaderboardPeer`, `authPeer`, `ratingPeer` and `paymentsPeer` those capabilities now carry. Organization recognizes email by shape rather than importing email's guard. A project without any of them bundles; one with them behaves as it did. A gate fails any shipped module that imports a kit package its package declares only as an optional peer: an `import`, an `export … from`, an `import()`, a `require()`, an `import x = require()`, an inline `type` specifier that `verbatimModuleSyntax` keeps, or a relative path into another package's source.
  
  Nothing degrades silently. A capability a feature needs is expected in the same Worker unless the adopter turns the feature off. Where it is missing, assembly refuses and says what is missing, which feature needs it, and both remedies: compose it in this Worker, or turn the feature off with the named setting. Support and organization are minor releases for this. Both features are on by default, so a Worker that composes support without auth, or organization without email, must now compose it or turn the feature off.
  
  - Multiplayer: a game with a `leaderboard` block needs `leaderboard()`. Off: remove the block. A game whose model moves balances, such as `craps`, needs `ledger()`. Off: remove the game. A game model declares it with `movesBalances`, and `wageringTable` sets it.
  - Matchmaking: a game with a `skillPool` needs `rating()`. Off: remove the `skillPool`.
  - Support: the in-app channel, on by default, needs `auth()`. Off: `submission: { enabled: false }`.
  - Organization: invitation mail, on by default, needs `email()`. Off: `sendInvitationEmail: false`. It was refused at the first invitation.
  - Payments: a product that credits a balance needs `ledger()`, as before. Off: remove its `grants.ledger` clause.
  
  A composed auth, ledger, leaderboard, rating or payments released before its peer surface is refused beside any capability that reads it, with the upgrade to make. Read as absent, it cost testers every observation, support every sender link, and matchmaking every invite by address. The peer ranges rise to the releases that carry the surfaces.
  
  `pithy testers list`, `status`, `roster` and `run` read tester activity through the project's composed auth. They passed none, so a project with auth read every tester unobservable, and `run` recorded a day of nobody observed. `readCohort` and the daily pass now require the argument, so a caller that leaves it out fails typecheck.
  
  A host Worker composes nothing, so the CLI hands it its peers. When a catalog credits a balance, the payments reconcile host is deployed from an entry `pithy` generates beside its config, importing the ledger from the project's own install. When a project composes auth, the testers host gets auth the same way. `pithy deploy --kit`, `pithy payments provision`, `pithy testers provision` and `pithy dev` all use it. Any other project deploys the host from its own `worker.ts`. So does a host installed from a release older than this one, exactly as before, since it reaches its peers itself. A current host beside a peer too old to hand one over is refused by name.
  
  A host that deployed is no longer reported as not deployed. The reason beside a kit host's outcome described the account before the deploy, in the present tense: `acme-prod-email: deployed. acme-prod-email is not deployed.` It now reads `acme-prod-email: deployed. It was not on the account.`
  
  A failed wrangler step prints wrangler's own error lines under the failure line, not only to its log file.

## 0.10.0

### Minor Changes

- [#644](https://github.com/pithy-sh/pithy/pull/644) [`cca38dc`](https://github.com/pithy-sh/pithy/commit/cca38dc6f86fc734b1267689b2ef98654ee674f7) Thanks [@kingmesal](https://github.com/kingmesal)! - A feature deployment has an address. A feature Worker answers on `https://<script>.<subdomain>.workers.dev`, and `pithy provision --feature` now derives that from the Worker's script name and the account's `workers.dev` subdomain, through the same resolver staging and prod use, and stamps it as the feature stanza's `vars.BASE_URL`. `originFor` reads that stamp inside a feature deployment, so the scaffolded `PUBLIC_ORIGIN` — and with it auth's base URL, email's links and payments' return URLs — is the feature's own origin instead of `http://localhost`. Only a `workers.dev` https origin is read, so a `BASE_URL` a feature inherits from the top level is never taken for its own. A declared environment never falls back to `workers.dev`. `pithy dashboard connect --env feature` registers the same address.
  
  A feature answers on that address and nothing else. Its generated stanza states `routes: []`, because wrangler inherits a top-level `routes` into every environment that sets none: a branch deploy took the project's custom domain, and with routes and no `workers_dev` it got no `workers.dev` address at all. A top-level `workers_dev: false`, which wrangler also inherits, means no address. `pithy deploy --env feature` verifies against the feature's own origin, read from the generated config.
  
  A feature deployment sends a magic link, and the link signs the person in.
  
  - **Every kit Worker a feature composes is provisioned for it**, not email's alone: the secrets manager, email, media, storage, payments, support, testers and vector — whatever the registry names that the branch composes. Each is deployed through the registry entry, resolver and gated deploy `pithy deploy` ships a declared environment's with, handed the feature, so its script, its Workflows, its buckets, its Vectorize indexes and its store entries are `<project>-f<issue>-<slug>--…`. A vector host's indexes are created for the feature with their declared shape and bound on its app Worker. A host that binds anything not the feature's fails rather than deploys: every key of its config is walked, each name parsed back to its project, issue and slug, each D1 or KV id followed through the account to the name it was created under, and a binding kind the gate cannot classify refuses too. `pithy deploy --env feature` redeploys them; `pithy feature destroy` deletes every one, and every Workflow they host, explicitly and first.
  - **A feature's secrets are created the way staging's and prod's are, less the token.** It gets its own master key and secrets manager, and the manager creates every generated `d1` secret through the same `mintDeclaredSecrets` pass the CLI dispatches with its own credentials: probed first, written with `create`, never over a value that is there. The CLI never holds a value, nothing depends on which run created the key, and a run that fails anywhere after the key exists is finished by the next one. The feature-only sealing path is gone. A manager's `create` is now one insert-if-absent, so two concurrent runs leave one value and the loser is told it exists.
  - **A feature holds no Cloudflare token.** Its manager binds no CF API token, hosts no rotation Workflow and runs no cron, so branch code never holds write access to the account's one Secrets Store, production's master key included. Nothing per feature is minted as a token, and `feature destroy` has nothing to revoke. A feature's key is created once by the CLI and deleted with the feature.
  - **Nothing is shared between a feature and any other feature, staging or prod, in its project or another in the account, except rate limiters, which features share with each other only.** Every store entry is the feature's own, a `global` secret's included.
    - **Feature names end the slug with two hyphens**: `<project>-f<issue>-<slug>--<thing>`. Nothing else Pithy composes holds two in a row, so no declared environment of any project composes a feature's name, and a slug that is a hyphen-prefix of a sibling's no longer composes the sibling's. The issue is read without leading zeros, so `feature/0643-foo` is `feature/643-foo`. The slug's legible minimum gave up the character, so no project name changes its cap.
    - **A project whose name carries an `f<digits>` segment can have no features**: `acme-f12-x`'s feature names were composable by `acme`'s branch `feature/12-x-…`, and its production names were too. `pithy init` refuses such a name, `pithy provision --feature` and `feature destroy` refuse a feature of it, and `pithy doctor` names the segment. Its staging and prod are unaffected, and nothing is renamed.
    - **No feature name is truncated.** A slug that does not fit every name its feature composes — every resource, Worker, kit host, Workflow, store entry and index — is refused by `pithy feature create` before a branch exists and by `pithy provision --feature` before anything is created, naming the longest slug the project takes at that issue. A fitted slug was a short hash, and a hash is a slug a sibling can have whole: `feature/12-login` owned `feature/12-c`'s names, and two long slugs of one issue composed one database. Ownership is an exact parse of project, issue and slug.
    - **A feature's rate-limit `namespace_id` is fixed by its limiter**: the declared namespace plus 1000000000, so `1001` is `1000001001` in every feature of every project. Features share it with each other and never with staging or prod. An offset cannot collide, so distinct limiters keep distinct namespaces, and two Workers bound to one namespace share one in the feature. A limiter that cannot be offset, with no `namespace_id`, one not in decimal digits, or one outside 1 through 999999999, is refused by `pithy provision --feature` before anything is created. The range 1000000000 through 1999999999 is reserved in every project: `pithy provision --env <any>` and `pithy deploy` refuse a Worker declaring an id there, in any stanza, and `pithy doctor` reports it and fails, whether or not the project has features. The id is read as the integer it spells, so `"01031275746"` is refused too. Nothing account-wide is created for rate limiting, and `feature destroy` has nothing of it to remove.
    - Feature names changed shape, so a feature provisioned by an earlier release is destroyed with that release's CLI. Its old names are exactly the ones another project could hold, so this one does not delete them.
  - **The manager-token race is closed**, for staging and prod: two concurrent `pithy secrets provision` runs could leave the store holding a token value Cloudflare had already revoked. A run now finishes only once the value it stored is still honored, rolling again if another run rolled after it.
  - **The app Worker is bound only to the hosts that deployed.** The bindings are written after the deploy, so a host that failed leaves none for the next deploy to ship, and a re-run whose host now fails takes back the one an earlier run wrote.
  - **An app Worker whose directory would give it a kit host's feature name** — `apps/email`, `apps/secrets`, any registry host — is refused before anything is created.
  - The routes a feature stanza gives up are named in the run's output, whether inherited or declared under a tracked `env.feature`. Rate limiters reach a tracked `env.feature` too, not only a stanza the run creates.
  - `createSecretIfAbsent` answers `created`, `present` or `unconfirmed` — a create that threw with an entry there afterwards may have been its own, and it no longer says otherwise. An entry Cloudflare lists as `deleted` is not counted as there, and a duplicate name is resolved to the oldest entry rather than trusted to be refused.
  - `pithy deploy`'s kit pass reads a feature's ids from the generated config's `env.feature`, not its top level.
  
  The dev login stays `dev`'s alone: no route, no seed and no link on a feature, where a magic link is how anybody signs in. A feature's seed is refused a secret, as `staging` and `prod` are, and never opens the dev secrets file.
  
  `pithy seed` hands a prepared set its Worker's own origin off `dev` as well: a declared environment's declared address, and a feature's `workers.dev` origin, looked up once a run. `--host <host>` overrides it in any environment. A bare host takes the environment's scheme, and one rule decides what a host is: every label a DNS label, nothing after the host, off `dev` no port and no `http`, and read as `new URL` reads it — a host it refuses is refused, and a spelling it rewrites is refused, so `127.1`, `0x7f.0.0.1` and `0.0.0.0` are the loopback they are. Loopback in any spelling, IPv6 included, is `dev`'s alone, and no IP address is a deployed Worker's origin.

- [#638](https://github.com/pithy-sh/pithy/pull/638) [`9db6488`](https://github.com/pithy-sh/pithy/commit/9db64888c864a1bce8c1f44de5bca24adb24e847) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy feature prune` frees the port blocks of features whose worktree and branch are both gone. `feature destroy` frees a block, but only from inside the worktree, so a worktree removed any other way — `git worktree prune`, a teardown script of your own, a directory deleted by hand — stranded its block, and the sweep of deleted checkouts never reached it, because the checkout it is filed under was still there. A block is freed only when its worktree's directory is gone from disk and its branch no longer exists locally: a branch that exists keeps it, checked out or not, and so does a directory on disk that has it checked out, pins it in a `.dev.config.json` — read at the worktree's root and at the project's place in it, for a project in a subdirectory — or is its `.worktrees/<issue>-<slug>`, registered with git or not. A `local:<path>` key is freed once its path is gone, and a `heads/<branch>` key is read as the branch a same-named tag shadows. The checkout it runs from is never freed, and no other checkout's blocks are judged. The worktree listing is read NUL-separated. It frees under the registry lock in one read-modify-write, and refuses outside a git repository, in a bare repository's worktree or a submodule, whose registry key other repositories can share, and when a `.dev.config.json` will not parse. The reclaim that rebuilds a lost registry, in `pithy dev`, `feature create` and `feature sync`, keeps exactly the blocks prune keeps, through the same predicate. `--dry-run` reads without the lock and writes nothing; `--json` carries `command`, `root`, `dryRun` and `freedBlocks`. `pithy doctor` marks the same blocks `← no worktree; pithy feature prune`, and its `--json` entries carry `orphaned`, decided by the function the command frees by. Allocation does not run it for you.

- [#640](https://github.com/pithy-sh/pithy/pull/640) [`3aeeeb3`](https://github.com/pithy-sh/pithy/commit/3aeeeb3035b05dc78540e4753749832e2a41d17c) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy upgrade --packages` moves the project's `@pithy-sh/*` dependencies, and `pithy doctor` now names the command that clears its line. Doctor used to tell every outdated package to run `pithy upgrade`, and `upgrade` reconciles config and wiring and never moved a version, so following the advice printed the same line again.
  
  `--packages` reads every `@pithy-sh/*` declaration in the root and `apps/*` manifests, `@pithy-sh/cli` included, and moves each `^`, `~` or exact range to the newest version it admits by rewriting the floor and keeping the operator. It installs once, at the root, under one rollback with the manifests and the lockfile, reads back what landed, and then reconciles in the same run. A version beyond a breaking boundary — a new major, or a new minor under `0.x` — is held and named; `--latest` is the explicit opt-in that crosses it. Workspace, link, git and other non-registry specs, and packages linked in from a checkout, are left alone and said so. A registry that does not answer moves nothing and fails the run. When `@pithy-sh/cli` itself moves, the reconcile is left to the new CLI.
  
  **It names the copied templates the move changed.** For each Worker with a React front end, the templates installed now are compared with the ones the move installs — read from disk, or from the published tarball after its `sha512` integrity is checked — and every copied file whose template changed is named: untouched, edited and needing a merge, new, or gone. It runs on patch moves too, because the refusal-code change a copied sign-in screen has to follow landed in the `@pithy-sh/ui-react` 0.3.0 → 0.3.1 patch. Nothing is rewritten.
  
  Doctor's rows gain `command`, `declaredAs` and `reason` in `--json`. The command is decided by the rule `--packages` moves by: `pithy upgrade --packages` when every range behind `latest` admits it, `pithy upgrade --packages --latest` otherwise, with a note when it crosses a breaking boundary, and `<pm> install` when every range already declares `latest` and only `node_modules` is behind. None is named, and `reason` says why, for a package the project does not declare, declares in a shape `--packages` leaves alone, links in from a checkout, or whose `latest` is deprecated or a prerelease. A CLI run from the project's own `node_modules` is told `pithy upgrade --packages` rather than a global install that leaves the project's copy where it was. `--latest` never lands on a deprecated, prerelease or unpublished `latest`. `pithy upgrade` without the flag is unchanged.

### Patch Changes

- [#639](https://github.com/pithy-sh/pithy/pull/639) [`979ab7a`](https://github.com/pithy-sh/pithy/commit/979ab7a7f0399264e1619f39f9e9b06b3ada4e0a) Thanks [@kingmesal](https://github.com/kingmesal)! - `doctor` no longer tells you to promote every unexplained `.dev.vars.local` key. A key named like a binding the Worker's `wrangler.jsonc` declares — any kind, at the top level, in any `env.<name>`, or in `previews` — is its own finding, and never goes into `vars`: wrangler refuses a config where a var and a binding share a name. The line names the Worker and the binding's kind, and says what dev does with the value: wrangler dev ignores it where the binding is at the top level, and hands the string over where the binding is only in an environment or a preview. It says remove it. In the root file, which reaches every Worker, it names each Worker that binds the key, and says move it into the files of the Workers that read it as a value, when one does. Each Worker's own file is judged against that Worker's secrets, bindings and vars, so a sibling's secret no longer hides a binding. A name in wrangler's `secrets.required` is a secret: it reads as shadowing one, never as dev-only. Any other dev-only key gets both outcomes, because doctor cannot know which is true: declare it in `wrangler.jsonc` `vars` if production needs it, delete it if nothing reads it. The root `.dev.vars` check says the same of a key named like a binding: delete it, never copy it into `dev.json`. `--json` carries the new finding as `devVarsLocal.shadowingBinding`, and the root `.dev.vars` one as the `bound` state.
- Updated dependencies [[`cca38dc`](https://github.com/pithy-sh/pithy/commit/cca38dc6f86fc734b1267689b2ef98654ee674f7)]:
  - @pithy-sh/core@0.7.4
  - @pithy-sh/email@0.3.8
  - @pithy-sh/secrets@0.2.7
  - @pithy-sh/cloudflare@0.3.1

## 0.9.5

### Patch Changes

- [#619](https://github.com/pithy-sh/pithy/pull/619) [`0af00fd`](https://github.com/pithy-sh/pithy/commit/0af00fd764dfb702bbab9983304ef702389d395a) Thanks [@kingmesal](https://github.com/kingmesal)! - A project that administers itself gets a service binding to itself. A Worker cannot fetch its own hostname — the subrequest loops back through the edge into the Worker it came from and hangs until Cloudflare answers 522, on a route that answers in a second and a half from outside — so the call has to be dispatched inside the runtime instead. Declare `administersItself: true` in the root `pithy.config.ts` and `pithy provision` writes a `SELF` entry into every stanza it generates, pointing at the script that stanza deploys as; the app reaches itself with `env.SELF.fetch(request)` and reads the binding's name off `@pithy-sh/core`'s `SELF_BINDING` rather than agreeing a string by hand. Feature environments are the reason this belongs to the kit: their stanza is regenerated on every `pithy provision --feature`, so an entry added by hand never survives to the deploy, and the script it must name is composed from the branch. The entry is written from the same `name` the writer settles in the same edit, so the two cannot disagree, and a re-run retargets in place rather than duplicating. `pithy worker rename` carries the entry to the renamed script, and `pithy doctor` names a declared self-administering project whose stanza binds no `SELF` — or binds one to a script that stanza does not deploy as — and fails the exit over it. The top-level `dev` stanza is deliberately left alone: the loop that ends in a 522 needs the edge, and a Worker reaching its own address locally is an ordinary request. A project that declares nothing gets no binding and no change to its stanza.
- Updated dependencies [[`0af00fd`](https://github.com/pithy-sh/pithy/commit/0af00fd764dfb702bbab9983304ef702389d395a)]:
  - @pithy-sh/core@0.7.2

## 0.9.4

### Patch Changes

- [#615](https://github.com/pithy-sh/pithy/pull/615) [`2343ba7`](https://github.com/pithy-sh/pithy/commit/2343ba7adfe352c7e4aadf5acc8856c42ea67ec4) Thanks [@kingmesal](https://github.com/kingmesal)! - A connection remembers which dashboard registered it. `status --verify`, `rotate` and `disconnect` built their client from `--origin` alone, so omitting the flag meant the hosted dashboard — and a connection registered against a self-hosted one was asked about at `app.pithy.sh`, which could not answer, and was reported as needing reconnection. The origin is recorded at connect and used by every later command; `--origin` still overrides and re-points the record, and a connection registered before the column falls back to its issuer. A management client that cannot be reached is now reported as `unreachable`, naming the address tried, rather than as a verdict on a connection nothing examined.
- Updated dependencies [[`2343ba7`](https://github.com/pithy-sh/pithy/commit/2343ba7adfe352c7e4aadf5acc8856c42ea67ec4)]:
  - @pithy-sh/core@0.7.1

## 0.9.3

### Patch Changes

- [#613](https://github.com/pithy-sh/pithy/pull/613) [`a55807c`](https://github.com/pithy-sh/pithy/commit/a55807c2508cb9eddba07ad918e6775be0506e6c) Thanks [@kingmesal](https://github.com/kingmesal)! - A deploy reports an address, not an address wearing the sentence's punctuation. The public URL and the version id are scraped out of wrangler's own output, and `\S+` was taking whatever wrangler wrapped them in — `https://staging.app.pithy.sh")` was printed as the place a Worker had been deployed to, and it reaches nothing when copied or clicked. A bracket the address itself opened is kept, so a path ending in one survives.

## 0.9.2

### Patch Changes

- [#608](https://github.com/pithy-sh/pithy/pull/608) [`4e09671`](https://github.com/pithy-sh/pithy/commit/4e0967141b7470be91ccce96c376ecefad17954f) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy dashboard connect` offers to open the approval page.
  
  The device-code flow printed a URL and a code and left the operator to select, copy and paste. It now states a key while it waits:
  
  ```
  Open https://app.pithy.sh/cli and enter ABCD-EFGH.
  Press o to open the link in the browser.
  ▸ Waiting for approval...
  ```
  
  A stated key, not a prompt. The command is already polling and must finish whether or not anybody touches the keyboard, so a blocking yes/no confirm could not work here — `pithy dev`'s `l` is the precedent and the reason. `connect`, `rotate`, `disconnect` and `status --verify` all offer it. The URL-and-code line is unconditional: a browser on another machine still gets both halves.
  
  The offer appears only at a real terminal — stdin and stderr, which is where these lines go. `--json`, a pipe on either of those, the new `--no-open`, and `PITHY_NO_OPEN` at any value each suppress the line as well as the open. **Windows offers nothing**: `cmd /c start` hands a URL to a command interpreter that re-parses it, `rundll32` strips the query string and `explorer.exe` refuses a URL with arguments, so the URL is printed and you open it yourself. The terminal is given back on every exit path — a normal return, a throw, `process.exit`, and Ctrl-C, which raw mode has turned into a byte.
  
  `DeviceAuthorization` carries an optional `verificationUriComplete`, the same page with the code already in it. It is opened when a client sends one and never printed, because it carries the code. Both URIs are now `http(s)` only, and both must name the origin the CLI was told to call: they arrive over the wire, a bare `z.url()` accepts `javascript:`, `file:` and `vscode:` alike, and an https URL anywhere on the web satisfied the scheme alone.
  
  One opener, one raw-mode reader. The platform dispatch moved to `platform/browser.ts` and the key reader to `terminal/keys.ts`, out of `dev/`, where `pithy dashboard` could not reach either and a second opener was one edit away. The URL is passed as an argument, never through a shell, and an opener that is missing or exits non-zero prints one line and never fails the sign-in. `ci/opener.test.ts` holds all three counts, and names every child process the CLI starts — a second opener has to start something, and a name list only catches the names somebody thought of.

- [#609](https://github.com/pithy-sh/pithy/pull/609) [`91a7735`](https://github.com/pithy-sh/pithy/commit/91a77354a9fb4ec25278e77e3bada64f4866e879) Thanks [@kingmesal](https://github.com/kingmesal)! - The scope prompt says how to take all of them, and `--scope all` does it without a terminal.
  
  `pithy dashboard connect` asks what a management client may do, over every scope the Worker composes. `@clack/core` already binds `a` to toggle all and `i` to invert, and nothing said so — a dozen composed capabilities meant a keypress per row for anybody who had not read the dependency's source. The prompt names both keys now.
  
  `--scope all` is that answer headlessly. It grants every scope the Worker composes, resolved from the same list the prompt renders, so a capability's new scope is in the grant the day it ships and CI hardcodes nothing that can go stale. `--json` reports what it resolved to. `--scope all` beside another `--scope` is refused, naming both, because they are two answers to one question.
  
  It is never the default, and it does not move what the prompt preselects: that stays the seam's own pair plus every declared read, and every write past it is still something a person asks for.
  
  It works on `--update`, which is the case it exists for: widening an existing grant after composing a new capability. Reading what a Worker composes needs no address, so a scope-only update resolves one and re-points nothing.
- Updated dependencies [[`2463acf`](https://github.com/pithy-sh/pithy/commit/2463acf1aa5f8daed37cfbc378fce9edd77afe69)]:
  - @pithy-sh/email@0.3.6

## 0.9.1

### Patch Changes

- [#604](https://github.com/pithy-sh/pithy/pull/604) [`fc8e142`](https://github.com/pithy-sh/pithy/commit/fc8e142e382e3257e2da800869d958ec20c360d1) Thanks [@kingmesal](https://github.com/kingmesal)! - A Secrets Store binding is its key in SCREAMING_SNAKE_CASE.
  
  `pithy secrets provision` wrote `"binding": "email-link-signing-key"` into `wrangler.jsonc`. A binding is an environment name, and environment names are capitals. The kit read and wrote a `cf-secrets-store` secret's registry key as its binding, verbatim, which went unnoticed while every such key happened to be in capitals — until [#596](https://github.com/pithy-sh/pithy/issues/596) moved the kebab-case link-signing key into the store.
  
  `secretBindingName` in `@pithy-sh/secrets` derives the binding now: every character that is not an ASCII letter or digit becomes `_`, then the whole is uppercased. `email-link-signing-key` binds as `EMAIL_LINK_SIGNING_KEY`, and `CLOUDFLARE_API_TOKEN` as itself. No word boundary is guessed, so a camelCase key is not split. The stanza writer, doctor's stanza check, the runtime reader, `.dev.vars` generation and the email host's template and env schema all go through it. The Secrets Store entry keeps the key's name: `<project>-<env>-email-link-signing-key`.
  
  `defineSecretRegistry` and `aggregateSecretRegistries` refuse two store secrets that derive one binding, and a key whose binding would start with a digit. Two Workers whose secrets derive one binding get neither value in `.dev.vars`, and `pithy dev` names both secrets and both Workers. `pithy provision --json` and doctor's `secretBindings` findings carry the `secret` beside its `binding`, and a remedy names `pithy secrets create <secret>`.
- Updated dependencies [[`fc8e142`](https://github.com/pithy-sh/pithy/commit/fc8e142e382e3257e2da800869d958ec20c360d1)]:
  - @pithy-sh/secrets@0.2.5
  - @pithy-sh/email@0.3.5

## 0.9.0

### Minor Changes

- [#597](https://github.com/pithy-sh/pithy/pull/597) [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy feature destroy` deletes the feature's Worker scripts.
  
  It deleted D1, KV, R2 and Secrets Store entries, and the feature manifest had no field for a script. Every
  teardown left its Workers deployed, answering on workers.dev and bound to databases it had just removed — one
  set per branch.
  
  **The manifest records every script name provisioning writes**, as `scripts`, before the config carrying it is
  written. `destroy` deletes each one the account confirms is deployed, scripts before resources, and reports each
  in `deletedResources` with `kind: "worker"`. A recorded name is honored only when it recomputes from the Worker's
  own two names, like every other manifest entry.
  
  **A feature provisioned before this has its own names torn down too.** Its manifest names no scripts, so
  `destroy` recomputes them from `apps/` in the two shapes that carry the feature's identity —
  `<project>-f<issue>-<slug>-<app>`, and the doubled `<project>-f<issue>-<slug>-<project>-<app>` from before [#587](https://github.com/pithy-sh/pithy/issues/587).
  Exact names, never a prefix. `featureWorkerScriptNames` in `@pithy-sh/core` is that pair.
  
  **A feature with a Secrets Store deployed under a name nobody recorded.** Provisioning wrote its generated
  config twice, once for the resources and once for the secrets, and the second write regenerated it from the
  tracked `wrangler.jsonc`: the script name, every binding id and every service target were dropped, and wrangler
  deployed the Worker as `<script>-feature`. It is one write now.
  
  **That `<script>-feature` Worker is not removed by `destroy`.** The name carries no issue and no slug, and every
  such branch of the project deployed over the same one, so no feature's teardown can claim it without taking down
  whichever branch deployed last. Once none is live, delete it with `wrangler delete --name <script>-feature`.
  
  `deprovisionFeature` and `destroyFeature` take `scripts` beside `provisioners`, and `workers`. The command builds
  both account seams from one set of clients, so neither can run without the other.

- [#599](https://github.com/pithy-sh/pithy/pull/599) [`ead1740`](https://github.com/pithy-sh/pithy/commit/ead17401ae8ad75366e86658604460d0aae14816) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy turnstile provision` writes the sitekeys where the front end reads them.
  
  A sitekey is a build input. The `pithy()` Vite plugin inlines the turnstile capability's client projection, and the projection reads `widgets.<mode>.sitekeys.<environment>` out of `pithy.config.ts`. Provisioning wrote `TURNSTILE_SITEKEY_<MODE>` into Worker vars and `.dev.vars` instead, where nothing read them. The config stayed blank, no widget rendered, and sign-in failed closed on staging and prod behind a successful provision.
  
  Provisioning now writes every environment's sitekey into the target Worker's `turnstile({ ... })` registration: Cloudflare's test sitekey for dev and staging, the real widget's for prod. String literals only, in place. An expression that already resolves to the value is left alone. The config is loaded back through the real loader, and a value the capability does not then resolve restores the file and refuses. Its output says a redeploy is required, because the build inlines the value.
  
  - **Stranded vars are removed.** Provision and deprovision strip any `TURNSTILE_SITEKEY_*` from the Worker's `wrangler.jsonc` and from `dev.json`. `pithy doctor` names any still in a Worker's `wrangler.jsonc`, in `dev.json`, or in the project root's `.dev.vars`, where [#53](https://github.com/pithy-sh/pithy/issues/53)'s writer put them.
  - **`pithy doctor` has a `Turnstile:` block.** It names each environment whose build renders no widget, with the remedy when there is one. It reports and never fails the exit. `--json` carries it as `turnstileSitekeys`.
  - **Environments beyond dev, staging and prod are named.** A declared `live` and every feature build have no sitekey slot, so their builds render no widget. `provision` lists them in `environmentsWithoutSitekeys` instead of leaving the bundle to say `enabled: false` in silence.
  - **One Worker for the read and the write.** The widget modes came from the first Worker composing turnstile while the sitekeys went to `--worker`. Both now come from the `--worker` target.
  - **`pithy add turnstile` scaffolds a visible widget**, so provisioning runs without a hand edit. It used to render `turnstile()`, whose default gates login with a widget nobody declared.
  
  `--json` for `turnstile provision` adds `sitekeys`, `strandedVarsRemoved`, `configFile`, `redeployRequired` and `environmentsWithoutSitekeys`.
  
  `@pithy-sh/turnstile`'s `TurnstileProvisioner` seam changes shape: `writeDev` takes the secret alone, `writeManagedSitekeys` is replaced by `writeSitekeys` and `removeStrandedSitekeyVars`, and the deprovisioner's `clearManagedSitekeys` by `clearProductionSitekeys` and `removeStrandedSitekeyVars`. `sitekeyVarName` is gone; `isStrandedSitekeyVar` finds what it named.

- [#600](https://github.com/pithy-sh/pithy/pull/600) [`32186ff`](https://github.com/pithy-sh/pithy/commit/32186ff9efe385665496f1ecafe315f4e248ae3a) Thanks [@kingmesal](https://github.com/kingmesal)! - Every `pithy` command refuses a flag it does not declare. `pithy doctor --bogus-flag yes` exited 0 with the output of `pithy doctor`, and a typo in a safety flag ran the unsafe version. It now exits 1 with `Unknown flag: --bogus-flag.` and the flags the command does take; under `--json` the refusal is one `{ "error": … }` line, `validation/invalid_input`, with an `unrecognized_keys` issue per flag. It is refused wherever it is typed, so `pithy secrets rotate API_KEY --dry-rn` is refused rather than run for real. A group refuses one too, so `pithy token --json` is no longer answered with usage. The check runs before `--version` and the hidden root flags, so neither prints over a typo.
  
  Remedies that cited an undeclared `--env` no longer do: the email settings check and host-env report name `pithy email provision` and `pithy secrets provision`, and `pithy deploy --kit` names `pithy <capability> provision`. Each spans every environment and takes no `--env`.

### Patch Changes

- [#601](https://github.com/pithy-sh/pithy/pull/601) [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f) Thanks [@kingmesal](https://github.com/kingmesal)! - A rollback no longer empties the secrets vault, or production's suppression list.
  
  `pithy migrate --rollback` steps back one migration in every database in scope. The secrets database's whole
  history is one migration whose `down` drops `pithy_secrets_system_secrets`, so any rollback destroyed every
  stored secret in place. And `EMAIL_SUPPRESSIONS` is one database bound by every environment, so a staging
  rollback also dropped production's suppression list.
  
  A capability now declares a table **retained** (`DatabaseSpec.retained`). `secrets` retains both vault tables;
  `email` retains `pithy_email_suppressions`. No `down` runs against a database while a retained table in it
  holds rows. A rollback, a `seed --redo` reset and a `remove --drop` all refuse, name each table and the row
  count, and move nothing. `--destroy-retained <n>` overrides, and `n` must equal the printed count. The refusal
  lives in the migration runner, recorded on each migration's own `down`, so a new command that reverses
  migrations inherits it.
  
  A rollback or reset scoped to one environment keeps any database another environment's stanza also binds,
  and says so. `--binding` narrows a run to one database. A rollback outside `dev` needs the phrase
  `yes, i really want to roll back <env>` (`--confirm-rollback`). After a partial rollback failure the remedy
  points at `pithy doctor`, not at a second rollback.
  
  `--json` gains `workers[].databases[].boundBy` on `migrate`, and `reset[].retained` and `reset[].boundBy` on
  `seed --redo`.

- [#601](https://github.com/pithy-sh/pithy/pull/601) [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy secrets deprovision` tears down one named environment, and counts the vault first.
  
  It used to walk every declared environment. One run, typed to clean up staging, deleted production's secrets database with it, and nothing asked.
  
  - **`--env` is required.** There is no default and no "all". With none, it refuses and lists the environments it could act on. Production is never in a default set, because there is no default set.
  - **A vault holding rows is counted before anything goes.** The refusal names the database and the count, and `--destroy-retained <n>` must match it. The same guard `pithy migrate --rollback` spends. It is counted again at the delete, so a row written in between is refused.
  - **The shared manager token goes with the last manager only.** Removing it for staging would have failed every rotation in prod.
  - **`pithy email deprovision --suppression` gets the same count.** The suppression list is retained too. It is counted before the first worker goes, and `--destroy-retained <n>` must match.
  
  `--json` for `secrets deprovision` now carries `env` and `managerTokenDeleted`.

- [#599](https://github.com/pithy-sh/pithy/pull/599) [`ead1740`](https://github.com/pithy-sh/pithy/commit/ead17401ae8ad75366e86658604460d0aae14816) Thanks [@kingmesal](https://github.com/kingmesal)! - `vector`, `storage`, `media`, `payments` and `support` provision the capability the `--worker` target composes.
  
  Each read its config from the first Worker composing the capability and wrote into `--worker`. With two Workers, `pithy vector provision --worker web` created `api`'s indexes and recorded them in `web`, which composed no vector, while `api` got no `VECTOR_PROVISIONED` record. The other four deployed or bound one Worker's capability against another's app database.
  
  One resolution now names the Worker and reads the capability off it. A Worker that does not compose the capability is refused before anything is created: `web does not compose the vector capability.` `pithy turnstile` resolves through the same function. `pithy payments reconcile` writes into no Worker and still reads the first Worker composing `payments`.

- [#600](https://github.com/pithy-sh/pithy/pull/600) [`32186ff`](https://github.com/pithy-sh/pithy/commit/32186ff9efe385665496f1ecafe315f4e248ae3a) Thanks [@kingmesal](https://github.com/kingmesal)! - A command about one environment composes each Worker for that environment. `pithy migrate --env`, `pithy upgrade --env` and `pithy deploy --env`'s pending count evaluated `pithy.config.ts` with `compositionEnvironment()` answering `undefined`, so a config whose migrations differ by environment was counted and migrated with the wrong set. `pithy feature destroy` composed for none while `pithy provision --feature` composed for `feature`, so a capability a config composes for deployed environments alone was provisioned and never torn down, its Secrets Store entries included; it now composes for `feature` too. `pithy token` derives CI permissions from `--env`'s composition, and whether `pithy deploy --env` and `pithy secrets --env` record an audit row is answered from that environment's. They, `pithy provision`, `pithy dashboard connect` and `pithy dev` now compose through one primitive, `project/composeFor.ts`, which stamps `ENVIRONMENT`, re-reads a config this run already evaluated for another environment, and restores what it found. `pithy remove --drop --env` reverses the migrations of that environment's composition; it reversed those of a composition for none, carried out of the Worker picker `pithy add`, `ui` and `worker sync` share, which now composes for the environment its caller names.

- [#598](https://github.com/pithy-sh/pithy/pull/598) [`ef0c77d`](https://github.com/pithy-sh/pithy/commit/ef0c77d550677a53503633301dfe79d9389f9929) Thanks [@kingmesal](https://github.com/kingmesal)! - A deploy creates nothing.
  
  `pithy deploy --env staging` left two empty D1 databases on an account, seven seconds before the upload.
  wrangler's `experimental-provision` is on by default for every deploy that is not a dry run: a binding it
  cannot resolve by id, by the live script's settings, or by name is created. It covers eight binding kinds,
  and for R2, queues and the namespace kinds the name is the id — so no reading of a config can tell a real
  bucket from one wrangler is about to make.
  
  Every `wrangler deploy` the CLI runs now carries `--experimental-provision=false`, for the Workers under
  `apps/` and the kit's alike, and `runWrangler` refuses any argv without it before it spawns — so no
  caller reaches wrangler around the rule, under whatever name it calls the seam by. wrangler rejects unknown arguments, so if it ever drops the switch a deploy fails loudly instead of
  creating anything. `pithy deploy --kit` no longer creates a media or storage bucket nobody provisioned; that
  Worker's row fails. The `deploy` scripts `pithy init` and `pithy worker add` write carry the switch too.
  
  The readable half is the refusal before anything is built. It read `env.<name>` of the tracked file, which
  missed three deploys: a bare one, which it never asked about; `--env dev`, which has no `env.dev`; and a
  feature environment, whose ids live in the generated config. It now reads the stanza the deploy ships —
  including the top level wrangler falls back to for a Worker with no `env.<name>` — and names each D1 and KV
  binding with no id. A bare deploy and `--env dev` are sent to `--env staging` or `--env prod`, because dev
  is local and has nothing to provision. `pithy env`'s line under a local stanza now says a bare deploy
  refuses it.

- [#600](https://github.com/pithy-sh/pithy/pull/600) [`32186ff`](https://github.com/pithy-sh/pithy/commit/32186ff9efe385665496f1ecafe315f4e248ae3a) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy doctor` reports migrations for every environment, each under its own name. It reported `dev`'s ledger alone, from a composition for no environment, and accepted an undeclared `--env` silently, so `pithy doctor --env prod` printed `2 pending — run: pithy migrate --env dev` on a project whose prod had no database. The `migrations` check now has one line per environment — `dev`, then each declared one — each composed and read for that environment: a count, `not provisioned` when its databases have no id, `skipped` when offline or without Cloudflare credentials, or `couldn't be checked` when its config, or another Worker's, does not compose. A read handed one Worker, which `pithy add`, `remove` and `upgrade --migrate` make too, refuses when the rest of the project does not compose for that environment, rather than reading a shared database as if the missing Worker's rows were undeclared. Only `dev` fails the exit. In `--json` the check is `{ ok, environments }` in place of `{ ok, ledger, env }`. Every other per-environment part of doctor composes for its environment too, never for none: each declared stanza's missing bindings come from that environment's composition, a prerequisite, option key or Durable Object export only a deployed environment's composition needs is reported, and the settings check judges every environment's capability instances. The Workers doctor lists are `dev`'s composition.

- [#599](https://github.com/pithy-sh/pithy/pull/599) [`ead1740`](https://github.com/pithy-sh/pithy/commit/ead17401ae8ad75366e86658604460d0aae14816) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy doctor` names `pithy turnstile provision` only where it clears a stranded sitekey var.
  
  Every stranded-var line ended "pithy turnstile provision … removes this". Provisioning edits its target Worker's `wrangler.jsonc` and `dev.json`, and refuses a Worker that composes no turnstile, which is where the old modes-from-one, vars-to-another split left them. Those lines never cleared. The project root's `.dev.vars`, where [#53](https://github.com/pithy-sh/pithy/issues/53)'s writer put the dev sitekey, was not read at all.
  
  Each finding now carries `removedBy` in `--json`: the Worker whose `pithy turnstile provision --worker <name>` clears it, or `null`. A `null` line says to delete the var by hand. The root `.dev.vars` is read and never edited.

- [#601](https://github.com/pithy-sh/pithy/pull/601) [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy email deprovision` and `pithy support deprovision` tear down one named environment, and leave what every environment shares to the last one.
  
  Both walked every declared environment. A run meant for staging removed production's email worker, or its classification worker. `email deprovision --suppression` from staging deleted the suppression list production binds. `support deprovision --storage` deleted the one support bucket, every environment's history in it, and `--routing-zone` stopped production's inbound mail.
  
  - **`--env` is required.** No default, no "all". With none, or one the project does not declare, it refuses before any credential is read and lists the environments it could act on. The same refusal the secrets, storage and media teardowns give.
  - **A shared part goes with the last environment.** `--suppression`, `--storage` and `--routing-zone` refuse while another declared environment still runs the capability's worker, naming it, before anything is deleted. The rule is `assertSharedLeavesLast` in `@pithy-sh/secrets`' `scope`, beside `deprovisionTarget`.
  - **The suppression list is still counted.** A list holding rows needs `--destroy-retained <n>` as before. The bucket's confirmation is `--storage` itself: R2 objects are not counted.
  - **`--json` carries `env`** on both.
  
  `--env production` on any of the five teardowns is now answered with `prod`, rather than with a list that omits it.

- [#597](https://github.com/pithy-sh/pithy/pull/597) [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy feature destroy` finishes for a feature whose Workers call each other.
  
  Cloudflare refuses to delete a Worker another Worker still binds unless the delete is forced. Teardown deleted a
  feature's scripts in `apps/` order without forcing, so `apps/web` calling `apps/api` put the callee first: the
  delete was refused, nothing else was removed, the manifest was kept, and every re-run failed the same way.
  
  **Each script teardown deletes is now forced.** Every one is the feature's own and goes in the same pass. Deleting
  callers first was the alternative, and it needs a graph teardown does not have: a recorded script may belong to a
  Worker that has left the branch, Durable Object bindings reach siblings too, and two Workers can call each other.
  Forcing also removes the Durable Objects a feature Worker hosts, which are the feature's.
  
  `CloudflareWorkersManager.deleteWorker` takes `{ force }`. Without it, nothing changes for any other caller.

- [#597](https://github.com/pithy-sh/pithy/pull/597) [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8) Thanks [@kingmesal](https://github.com/kingmesal)! - A feature Worker carries the project once: `replay-f69-demo-board`, not `replay-f69-demo-replay-board`.
  
  `featureWorkerName` documents `<project>-f<issue>-<slug>-<worker>`, where the last segment is the `apps/<worker>`
  directory. Provisioning handed it the deploy name instead, and a scaffolded Worker's deploy name already leads
  with the project. The doubled segment was not only untidy: the name is held to the Worker cap of 63, and the
  second `<project>-` was paid for by hashing the slug or the directory — the segments a reader needs.
  
  **`ProvisionScope.worker` now takes both of a Worker's names, `{ app, script }`.** The two scopes compose from
  different ones. A feature builds on the directory. A declared environment still falls back to wrangler's
  `<script>-<env>`, so staging and production names are unchanged — a declared name still wins, and a stanza that
  names nothing still deploys where it always did. Code calling `scope.worker("replay-board")` passes
  `{ app: "board", script: "replay-board" }`.
  
  Both computations of the address read those names from one function, `provisionWorkerNames`: the service target
  a sibling calls, and the stanza `name` the deploy reads. Fixing only one of them would have pointed every
  `service` binding at a script nobody deploys.
  
  **A feature live across the upgrade redeploys under the new name.** Its next `pithy provision --feature` and
  deploy publish `<project>-f<issue>-<slug>-<app>`, and the old doubled-name script keeps running beside it until
  `pithy feature destroy`, which looks for both names ([#592](https://github.com/pithy-sh/pithy/issues/592)). Any Durable Object state on the old script stays on
  it.

- [#601](https://github.com/pithy-sh/pithy/pull/601) [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy migrate` and `pithy seed` say what they are on, while they are on it.
  
  On a remote environment every migration statement and every seeded row is a REST round trip. A run took
  minutes and printed its first character when it had finished, so a slow schema change and a hung one looked
  the same, and the instinct was Ctrl-C in the middle of it. Each step is now named as it starts, one plain
  `▸` line: the check before the first write (`▸ Checking DB, SECRETS...`), each database and the Workers it
  serves (`▸ DB (app) for api, collab...`), each migration (`▸ Applying 0300_auth_0001_init to DB...`,
  `▸ Rolling back … on DB...`), and each seeded store (`▸ Seeding things on DB for api...`).
  
  The end-of-run report is unchanged, byte for byte. `--json` prints none of it and still writes exactly one
  line. A missing TTY prints all of it. Reading the ledger stays quiet, so `pithy doctor` and `pithy deploy`'s
  pre-upload check are unchanged.
  
  **The same lines now appear in every command that migrates or seeds as a side effect:** `pithy provision`,
  `pithy add`, `pithy remove --drop`, `pithy upgrade --migrate`, `pithy feature create` and `pithy feature sync`.
  Under `--json` they do not.
  
  Core gains `beforeEachMigration`, the hook that hears each migration's name and direction ahead of its body.
  It keeps a `down`'s retained declaration, which a hand-rolled wrapper would lose.
  
  The gate that finds long commands by their captured subprocesses cannot see a command slow on REST. Migrate
  and seed are held by runtime gates that require every round trip through their store seams to follow a step
  naming that store. No other REST-bound command is held by anything, and `ci/narration.test.ts` says so.

- [#601](https://github.com/pithy-sh/pithy/pull/601) [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f) Thanks [@kingmesal](https://github.com/kingmesal)! - The narration gate follows a relative `import()` written as a template literal, and refuses one built at runtime.
  
  A command that reached a silent package-manager spawn through `` await import(`../dev/ports`) `` passed every narration test. The edge between modules read only quoted specifiers. A template literal with nothing interpolated is now the same edge. A relative specifier built from a literal, `` import(`../${name}`) `` or `import("../" + name)`, fails the build naming the file. An `import(spec)` through a variable is not seen, and `ci/childProcesses.ts` says so.
  
  Two CLI gates the same work left red are green again: the credentialed-child exceptions no longer name two modules that stopped spawning, and `ci/childProcesses.test.ts` is registered as reading only its own package. No command's behavior changes.

- [#601](https://github.com/pithy-sh/pithy/pull/601) [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add`, `pithy remove`, `pithy worker add` and `pithy feature create` say when they are installing.
  
  Each ran its package manager captured and silent. A cold `bun add` or `<pm> install` is minutes with nothing on
  the terminal, which reads as a hang. Every package-manager run now goes through one primitive that names the
  command line before the child starts: `▸ Running bun add @pithy-sh/auth...`, `▸ Running bun remove …`,
  `▸ Running bun install...`. `pithy add --eject` names the install that promotes a fork's dependencies the same
  way. `--json` prints none of it and still writes exactly one line. A missing TTY prints all of it.
  
  The narration gate claimed every captured subprocess and looked for `runWrangler(` by name, so it saw none of
  these. It now finds children through `child_process` itself — however the binding is imported, aliased,
  namespaced, destructured or `promisify`'d — and follows every declaration that reaches one to a step. What it
  cannot follow fails the build. What it does not see is written in `ci/narration.test.ts`.

- [#601](https://github.com/pithy-sh/pithy/pull/601) [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f) Thanks [@kingmesal](https://github.com/kingmesal)! - A remedy names only flags its command has.
  
  The email host's boot and `pithy doctor` messages said `Run pithy secrets provision --env <env>.` for both host secrets, and `Run pithy email provision --env <env>.` for every binding and var. `pithy doctor`'s missing-suppression-list finding named `pithy email provision --env prod`, and `pithy deploy --kit` named `pithy <capability> provision --env <env>` for a skipped kit Worker. None of those commands takes `--env`. citty ignored a flag a command did not declare, so an operator who typed `--env staging` provisioned every declared environment, production included, believing they had named one. The CLI refuses such a flag now, so a remedy naming one fails rather than misleads.
  
  Each now names the command as it runs: `pithy secrets provision`, `pithy email provision`, `pithy <capability> provision`. `docs/commands/deploy.md` and `docs/commands/secrets.md` say the same.
  
  The gate that holds action lines to the CLI read two packages and one key. It reads every package now: command names from every `action:` and host-env `command:`, flags from every string literal and every command page's prose.

- [#601](https://github.com/pithy-sh/pithy/pull/601) [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy remove --drop` counts retained rows over the whole database, not the capability it drops.
  
  A drop reversed one capability's migrations with a provider built from that capability alone, so both the preflight and the runner's own guard counted what it declared. A capability sharing `SECRETS` with the vault declares nothing, so its `down` ran while the vault held rows. A `down` that dropped the vault's table took it.
  
  - **The count is database-wide, as a rollback's is.** The drop merges the Worker's whole composition with every Worker discovered beside it, and counts every table any of them declares retained. Only the dropped capability's migrations are reversed, and only its databases are visited, so dropping a capability from `DB` is not refused over the vault.
  - **Core's `dropMigrations` takes the part and the database apart**: `dropMigrations(db, { database, reverse })`. It counts `database`, reverses `reverse`, and refuses to reverse a migration `database` does not carry.

- [#601](https://github.com/pithy-sh/pithy/pull/601) [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy storage deprovision` and `pithy media deprovision` tear down one named environment.
  
  Both walked every declared environment. `--storage`, run to clear staging's uploads, emptied and deleted production's bucket with it, and `media` took production's `MEDIA` namespace too. Nothing asked, and there was no way to name one environment.
  
  - **`--env` is required.** No default, no "all". With none, or one the project does not declare, it refuses before any credential is read and lists the environments it could act on. The same refusal `pithy secrets deprovision` gives, from the same function, now in `@pithy-sh/secrets`' `scope`.
  - **Only that environment's worker comes down.** Its bucket, and for media its namespace, go only with `--storage`.
  - **`--json` carries `env`.** `secrets deprovision` emits the same key rather than `environment`, so three teardowns and the eight commands that already said `env` agree.
  
  The gate on D1 deletes now sees a delete made through `pithy feature destroy`'s provisioners, not only one that spells `deleteDatabase`. `feature destroy` itself still deletes a feature's own `SECRETS` and `EMAIL_SUPPRESSIONS` without a count, deliberately, and `docs/commands/feature.md` says so.

- [#601](https://github.com/pithy-sh/pithy/pull/601) [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f) Thanks [@kingmesal](https://github.com/kingmesal)! - `email-link-signing-key` is a Secrets Store entry per environment, and a link verifies only where it was minted.
  
  It was an encrypted row in each environment's D1 vault, declared `global`. A rollback, a `seed --redo` or a teardown an operator agrees to reaches the vault, and a staging rollback took the key. It is the one secret whose loss outlives the system: every link already in an inbox stops verifying.
  
  - **The key lives outside every D1.** `backend: "cf-secrets-store"`, `scope: "environment"`: one entry, `<project>-<env>-email-link-signing-key`, none shared. `pithy secrets provision` creates it when absent and binds it in the app Worker; `pithy email provision` binds the same entry in the email host. The host signs, the app verifies.
  - **A token names its audience.** Callback tokens are `v: 2` and carry `aud`, the origin their links point at. The routes refuse a token presented anywhere else, so a key misconfigured as shared still cannot let a staging link act on production — the unsubscribe route included, which writes into the suppression list both environments bind.
  - **Rotation keeps its versions.** The entry holds the `{ currentVersion, versions }` envelope, so a link minted under a retained previous version still verifies.
  - **`pithy doctor` reports the move.** A missing Secrets Store entry, and a key still held in an environment's D1 vault, are each a `Settings:` finding for that environment.
  - **`pithy secrets rm --backend d1`** removes the row a moved declaration left behind, one named environment at a time. A plain `rm` routes by the declaration and would delete the live entry.
  
  **Moving the key invalidates links already sent.** The D1 value is sealed under a master key no command can read, so it cannot be carried into the new entry as a previous version, and links minted before this release name no audience. They answer `email/invalid_token`. The path is in `docs/commands/secrets.md#moving-a-secret-off-d1`.

- [#599](https://github.com/pithy-sh/pithy/pull/599) [`ead1740`](https://github.com/pithy-sh/pithy/commit/ead17401ae8ad75366e86658604460d0aae14816) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy turnstile provision` refuses before it creates anything.
  
  The sitekey writer ran last, after the dev secret, the staging secret, a real production widget and the prod secret. Its refusals read only the config source, so a refused run had already minted a widget and stored both secrets. The docs said "Nothing is written". The rerun reused the widget and warned about a secret that was in fact stored. `deprovision` deleted the widgets and secrets before its sitekey edit refused, and left the stranded vars behind.
  
  Every refusal is now decided first: a domain another widget covers, production widgets of which some exist and some do not, and a sitekey the writer would refuse. A production sitekey Cloudflare has not issued yet can only go into a string literal. `deprovision` checks its edit before it deletes anything. A config whose `turnstile({` does not open a line is refused with a sentence that says so.
  
  `TurnstileProvisioner` gains `findProductionWidget` and `assertSitekeysWritable`, and `TurnstileDeprovisioner` gains `assertSitekeysWritable`. `PlannedSitekeys` is the shape they check.

- [#599](https://github.com/pithy-sh/pithy/pull/599) [`ead1740`](https://github.com/pithy-sh/pithy/commit/ead17401ae8ad75366e86658604460d0aae14816) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy upgrade` no longer overwrites an option a registration supplies as a shorthand or through a spread.
  
  The key scanner recorded a key only when a colon followed it. `turnstile({ widgets })` and `turnstile({ ...base })` read as missing `widgets`, so `pithy upgrade` appended the manifest default after them. The later key wins, and a project's real sitekeys were replaced with blanks. `pithy doctor` reported the same drift and failed its exit.
  
  A key now counts as present however it is written: `key: value`, a shorthand, a method or an accessor. A registration that spreads or computes keys might carry any option, so nothing is reported or written for it. `pithy add` asks the same question before refusing a required option, so a spread registration is not refused either.
- Updated dependencies [[`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`ead1740`](https://github.com/pithy-sh/pithy/commit/ead17401ae8ad75366e86658604460d0aae14816), [`ead1740`](https://github.com/pithy-sh/pithy/commit/ead17401ae8ad75366e86658604460d0aae14816), [`32186ff`](https://github.com/pithy-sh/pithy/commit/32186ff9efe385665496f1ecafe315f4e248ae3a)]:
  - @pithy-sh/core@0.7.0
  - @pithy-sh/secrets@0.2.4
  - @pithy-sh/email@0.3.4
  - @pithy-sh/cloudflare@0.3.0
  - @pithy-sh/turnstile@0.3.0

## 0.8.0

### Minor Changes

- [#585](https://github.com/pithy-sh/pithy/pull/585) [`9b7573f`](https://github.com/pithy-sh/pithy/commit/9b7573f64a863ac22680465b221d6f229568ee33) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy doctor` now reports an `env.<name>` stanza that silently goes without something its own top level declares.
  
  Most of a `wrangler.jsonc` flows down into an environment. A minority does not — `vars`, `version_metadata`, and
  every binding block among them — and a key in that minority declared at the top and left out of a stanza is simply
  **absent** in that environment, with no error and one warning inside a deploy whose output nobody is reading. The
  kit's own first adopter shipped staging and prod with no `CF_VERSION_METADATA` binding that way, which left
  `pithy deploy`'s post-deploy version check permanently inconclusive on both.
  
  The new `Environment inheritance:` block names the Worker, the key, the environment, and what that environment goes
  without — the binding or variable names, read out of your own config rather than from a description of what the key
  is for. It **reports and never fails the exit**: every project scaffolded before this landed is in this state for
  `version_metadata`, and an upgrade that turns a green `pithy doctor` red in CI is a surprise rather than a
  diagnosis. `--json` carries it as `environmentInheritance`.
  
  **The rule is wrangler's, and a test says so.** The kit states the non-inherited keys once, in
  `project/wranglerInheritance.ts`, and `wranglerInheritance.test.ts` holds that list to wrangler's own
  `notInheritable(…)` call sites and to its `EnvironmentNonInheritable` interface — so a wrangler release that adds a
  key, or moves one across the line, fails the build instead of quietly narrowing the check. That gate exists because
  the first hand-written version of this rule was wrong about two of its four names within a day: `observability` and
  `triggers` read like per-environment settings and are both inherited.
  
  `pithy init` and `pithy worker add` now repeat what they must. Both scaffolders read the list rather than restating
  it, so the next key wrangler adds reaches them without anybody remembering to come back.

- [#585](https://github.com/pithy-sh/pithy/pull/585) [`9b7573f`](https://github.com/pithy-sh/pithy/commit/9b7573f64a863ac22680465b221d6f229568ee33) Thanks [@kingmesal](https://github.com/kingmesal)! - The Worker you deploy now carries the environment in the middle too — `<project>-<env>-<worker>`.
  
  Every other resource the kit names puts the environment second. The adopter's own Worker put it last, because
  wrangler appends `--env` to the top-level `name` and nothing ever wrote one. So `acme-staging-db` and
  `acme-board-staging` sat nowhere near each other in an account holding two environments. `pithy init` and
  `pithy worker add` now stamp `env.<name>.name` in the kit's shape, and `scaffoldParity.test.ts` holds both
  producers to it.
  
  **Nothing existing is renamed.** The fallback stays wrangler's suffix, so a project that never declared a name
  deploys exactly where it always did, and `pithy provision` now *reads* a declared name instead of recomputing
  one over it — that reversal is argued in `provisionScope.ts`, because recompute would have renamed every
  adopter who took the new shape, on their next provision, taking routes and service bindings with it. Service
  bindings resolve to the callee's declared name for the same reason. `pithy doctor` reports a project still on
  the suffix as an optional convention, never a fault, and says what a rename costs.
  
  **And eight worker names are now reserved.** Under this shape `apps/email` would deploy `acme-staging-email` —
  byte-identical to the email capability's own host Worker, which `wrangler deploy` would replace in silence.
  `pithy init --worker`, `pithy worker add` and `pithy worker rename` refuse any name a capability's host owns,
  and `pithy doctor` reports a project that already declares one. The set is read from the host registry at run
  time, so a capability that ships a host later is covered the day it is registered.

- [#585](https://github.com/pithy-sh/pithy/pull/585) [`9b7573f`](https://github.com/pithy-sh/pithy/commit/9b7573f64a863ac22680465b221d6f229568ee33) Thanks [@kingmesal](https://github.com/kingmesal)! - Long commands narrate themselves.
  
  `pithy deploy` printed nothing at all until it had finished. For minutes, while it built front ends and
  uploaded Workers. Someone who knows the command works waits it out; someone who does not cannot tell a
  slow upload from a hung one, and the first thing they reach for is Ctrl-C in the middle of a deploy.
  
  This was solved once already, for `pithy provision` ([#515](https://github.com/pithy-sh/pithy/issues/515), [#531](https://github.com/pithy-sh/pithy/issues/531)) — and `deploy` never inherited it,
  because the seam was called `ProvisionProgress` and lived in `provision/environment.ts`. Nothing about
  either said *this is how a long command narrates itself*. It said *this is how provisioning narrates
  itself*, which is why the second long command decided the question again and decided it differently.
  
  So the vocabulary moved to `terminal/progress.ts`, under no capability and no command, and it is ambient
  rather than threaded. A producer raises a step; the span decides whether anyone hears it. That is what
  lets `capabilities/hostDeploy.ts` — the one path every kit Worker is deployed through — narrate the
  upload for `pithy deploy --kit` **and** for every `pithy <capability> provision`, through two kit
  packages that carry no progress parameter and should not grow one.
  
  `withErrorReporting` opens the span, which is the wrapper every command body already runs inside. A
  command written next year narrates without deciding to.
  
  **The gate is `--json`, and only `--json`.** A machine reads exactly one line, exactly as it did. It is
  deliberately not the TTY: a run in CI is the run whose log most needs to say where it got to, and these
  are plain lines printed once and never redrawn — no spinner, no cursor movement — so a redirected stdout
  takes them unharmed.
  
  **A human `pithy deploy`'s output shape changed.** The per-Worker line each Worker settles as is printed
  as that Worker settles rather than in a block after the last upload; it **moved**, so it is not printed
  twice, and the same is true of each kit capability's row. The migration warning now comes first, before
  the first upload. The `--json` payload, its keys, and every exit code are unchanged.
  
  Fixes [#578](https://github.com/pithy-sh/pithy/issues/578).

### Patch Changes

- [#585](https://github.com/pithy-sh/pithy/pull/585) [`9b7573f`](https://github.com/pithy-sh/pithy/commit/9b7573f64a863ac22680465b221d6f229568ee33) Thanks [@kingmesal](https://github.com/kingmesal)! - A deploy to a named environment publishes that environment.
  
  `pithy deploy --env staging` shipped a Worker composed as `dev`, publicly, and reported success. Two
  mechanisms met. The front end's build was handed `ENVIRONMENT`, which `@cloudflare/vite-plugin` does not
  read to select a wrangler environment — it reads **`CLOUDFLARE_ENV`** — so every build emitted the
  top-level stanza. And `vite build` writes `.wrangler/deploy/config.json`, which redirects the following
  `wrangler deploy` to that flattened output, where `--env staging` matched nothing and was silently
  ignored. The Worker that landed carried dev bindings, dev vars, no routes, and `workers.dev` open, with
  `registerDevLoginRoute` mounted on it.
  
  The build is now told both names, because they are two variables with two jobs. A feature environment is
  told a third, `CLOUDFLARE_VITE_WRANGLER_CONFIG_PATH`, so the build reads the generated config its ids
  live in — which is what lets the feature path stop passing `--config` for a Worker with a front end. That
  branch was broken in the opposite direction: an explicit `--config` beats the redirect, and the source
  config carries no `assets.directory` because only the build writes one, so a feature deploy of a UI
  Worker failed on exactly that, every time.
  
  **The gate is the point, and it is not "`CLOUDFLARE_ENV` is set".** After the build and before the
  upload, deploy resolves the configuration wrangler will actually read — an explicit `--config`, else the
  redirect, else the Worker's own `wrangler.jsonc` — and holds it to what the project declares for the
  environment that was asked for: the script name, and `vars.ENVIRONMENT`. They disagree and that Worker is
  not deployed, naming the file it was about to ship. The class has now produced two mechanisms in one
  command, so the invariant is stated about the file that ships rather than about either of them.
  
  `--env dev` no longer passes `--env` to wrangler or `CLOUDFLARE_ENV` to the build: `dev` is the top-level
  stanza, and `DeclaredEnvironments` forbids a project from writing an `env.dev` for wrangler to find.
  
  A probe that cannot reach the declared origin now reads as a failure — `deployed, and not verified.` —
  rather than as an indented note under a `deployed.` line. It already failed the command; it did not say
  so, and an operator was told to check a route while the wrong Worker sat on a public URL.
  
  `@pithy-sh/vite` also resolves its environment from `CLOUDFLARE_ENV` when `ENVIRONMENT` is unset, so a
  hand-run or CI `CLOUDFLARE_ENV=staging vite build` no longer inlines dev projections beside staging's
  Worker config.
  
  **The gate reads both of wrangler's inputs, not just the argv.** wrangler resolves the environment as
  `args.env ?? CLOUDFLARE_ENV`, so an operator with `CLOUDFLARE_ENV=prod` exported in their shell who runs
  a bare `pithy deploy` publishes the **prod** stanza — and a gate reading the argv alone expects the
  top-level one and approves it, blessing exactly the class of mistake it exists to refuse. The same two
  inputs are read here now, in the same precedence, and a refusal names the variable when the variable is
  what selected the stanza, because an operator told to rebuild would never find it.
  
  **A scaffolded Worker's deploy scripts name the Worker's own configuration.** `vite build` leaves a
  `.wrangler/deploy/config.json` redirect, and wrangler searches for it upwards — so
  `bun run build && bun run deploy:staging` reproduced this defect in a script the kit wrote, and a Worker
  with no front end could be redirected by a sibling's build higher in the tree. `wrangler deploy --config
  wrangler.jsonc --env <name>` deploys the tracked file or nothing. Once a Worker has a front end those
  scripts fail rather than ship, because the tracked `assets` stanza carries no `directory` — that Worker
  is `pithy deploy`'s to ship, which builds what it deploys and holds the result to the environment asked
  for.
  
  **And a capability host Worker publishes the name the kit gave it.** `pithy <capability> provision` — and
  `pithy deploy --kit` with it — shelled `wrangler deploy --config <generated>` with no stanza named and no
  gate at all, so `args.env ?? CLOUDFLARE_ENV` reached the operator's shell. A generated host config has no
  `env` section, wrangler's missing-stanza branch only *warns*, and `appendEnvName` runs anyway: an
  exported `CLOUDFLARE_ENV=prod` published `acme-prod-email-prod` instead of `acme-prod-email`. A Worker
  under a name nothing references, while every binding pointing at the real one resolves to the old script
  or to nothing — and no symptom at all on a machine that exports nothing, which is the third time this
  class has arrived by a new route.
  
  The argv states its stanza now, in wrangler's own spelling for the top level (`--env=`), and a gate holds
  it to the Worker its configuration declares: the name that ships must be the declared one, **and** the
  argv must say so rather than leaving it to a shell, because an assertion about the name alone is green on
  the machine that writes the defect. A deploy that would publish something else refuses and names
  `CLOUDFLARE_ENV` when the variable is what chose.
  
  `pithy deploy` keeps refusing rather than suppressing, and that difference is deliberate: there,
  `CLOUDFLARE_ENV` also steers the front-end build whose output is what ships, so silencing it on the
  upload alone would point the build at one stanza and the deploy at another. A host deploy runs no build.

- [#585](https://github.com/pithy-sh/pithy/pull/585) [`9b7573f`](https://github.com/pithy-sh/pithy/commit/9b7573f64a863ac22680465b221d6f229568ee33) Thanks [@kingmesal](https://github.com/kingmesal)! - The upgrade command the notifier prints now resolves the registry's `latest` tag.
  
  `bun update`, `pnpm update` and `yarn global upgrade` each honor the version range an earlier global install
  recorded — and for a `0.x` release a caret pins the minor, so `^0.5.0` could never reach `0.7.1`. The command
  ran, reported success, installed nothing, and the notice came back on the next invocation. Those three rows
  now use the install verbs, which name no range: `bun install -g`, `pnpm add -g`, `yarn global add`. The deno
  row gains `-f`, without which it refuses to replace an existing shim and exits 1 — and an upgrade is always
  run against an existing shim. Homebrew and npm are unchanged; neither records a range to respect.
- Updated dependencies [[`9b7573f`](https://github.com/pithy-sh/pithy/commit/9b7573f64a863ac22680465b221d6f229568ee33)]:
  - @pithy-sh/core@0.6.2

## 0.7.1

### Patch Changes

- [#576](https://github.com/pithy-sh/pithy/pull/576) [`7d9a7c4`](https://github.com/pithy-sh/pithy/commit/7d9a7c48e26dffd9d1062af0b743049b967e78e1) Thanks [@kingmesal](https://github.com/kingmesal)! - A release now publishes what it built.
  
  `release:local` never ran a build. It versioned the packages and published whatever `dist/` was lying in the checkout, so the 2026-09-14 release put twenty-two packages of weeks-old compiled code on npm under fresh version numbers — and `@pithy-sh/organization`, never built in that checkout at all, with no `dist/` and every deep import resolving to nothing.
  
  This is those twenty-two, republished from a build. Nothing in the source changed; the artifact did.
  
  The release builds now, after the bump and before the publish, and packs every tarball through the gate CI already ran. `packFaults` gains the one question a tarball can answer about how old its build is: the version compiled into `dist/version.generated.js` must be the version being published.
- Updated dependencies [[`7d9a7c4`](https://github.com/pithy-sh/pithy/commit/7d9a7c48e26dffd9d1062af0b743049b967e78e1)]:
  - @pithy-sh/cloudflare@0.2.3
  - @pithy-sh/core@0.6.1
  - @pithy-sh/email@0.3.3
  - @pithy-sh/secrets@0.2.3
  - @pithy-sh/turnstile@0.2.3

## 0.7.0

### Minor Changes

- [#574](https://github.com/pithy-sh/pithy/pull/574) [`afc4235`](https://github.com/pithy-sh/pithy/commit/afc4235968d9d6b31470a356da1a95936a6fe98c) Thanks [@kingmesal](https://github.com/kingmesal)! - Signing out of your app no longer destroys the dev login.
  
  `pithy seed` used to mint a session row and the dev-login route handed that one row to a browser. A session is consumed by ordinary use, so the product's own sign-out revoked it — and from then on pressing `l` answered `404 No dev login has been seeded`, with a reseed in another terminal as the only way back in. Any sign-out did it, and testing sign-out is a normal thing to do while building a product that has one.
  
  The seed now mints a signed **claim** naming the user, and the route exchanges it for a fresh session each time the link is opened. Sign-out revokes the session it should and leaves the way back in alone.
  
  Three things follow from it. `pithy_auth_sessions` holds no row until somebody actually signs in, so a seeded session no longer appears in admin panes as a device nobody used. The fingerprint that made a stored token stale after a secret rotation is gone, because nothing is stored to go stale. And a rotation now invalidates the claim instead — reseed after one, which was already the expected move.
  
  **Breaking: `logs/dev-login.json` changes shape.** `cookieName` and `cookieValue` are replaced by `claim`. Anything reading that file for a cookie must instead open `DEV_LOGIN_ROUTE` with the claim in the `t` parameter; `pithy dev` already does. Reseed once after upgrading — an artifact from an older release has no claim in it and is refused as unreadable rather than half-honored.
  
  The claim is a credential, and `pithy dev` keeps it out of the terminal on every run that can open a browser itself. A non-interactive run, or one with two workers composing auth, must print a link somebody clicks, so it prints one — `claimIsPrinted` in `dev/devLogin.ts` is where that boundary is stated and asserted.

- [#573](https://github.com/pithy-sh/pithy/pull/573) [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2) Thanks [@kingmesal](https://github.com/kingmesal)! - Tenancy, out of the box.
  
  Organizations, memberships, roles you define with the powers they hold, invitations bound to an address, ownership that moves only when somebody accepts it, and an acting selection proved against a live membership on every request. The model the Pithy dashboard itself runs on.
  
  **You declare the roles**, because a coaching academy's `coach` and `student` are parallel where a dashboard's `owner`, `admin` and `member` nest — and a capability that assumed either shape would refuse the other. Nesting is asserted only where you claim it. Five power names are the kit's, because it ships the routes that gate on them; yours sit beside them under your own vocabulary, and your handlers import them as typed values rather than reading strings out of a config file. `pithy add organization` scaffolds the catalog and never overwrites one.
  
  `administrativePower` is named rather than inferred from a role spelled `admin`, so an account with one owner and one admin does not become unadministrable when the admin leaves. Assignability is derived by exclusion, so a role you add is assignable by default and excluding it is the deliberate act.
  
  **What a membership is worth is what makes the refusals load-bearing.** A caller naming an organization they do not belong to gets a 404 byte-identical to the one for an organization that does not exist, because a distinguishable refusal is an existence oracle and iterating it produces your customer list. A role is decoded off the row and refused when the catalog does not know it, never asserted against a matrix that would deny everything today and allow it after one refactor. Nothing about a role rides on the session — only the id of the chosen organization — so removing a membership row is the whole of revocation and takes effect on the next request with no sign-out.
  
  The acting membership lands on its own context variable rather than on the auth one, because "signed in" and "a member of this organization" are two conditions and merging them makes them one. Composing this alongside Better Auth's `organization()` plugin is refused at boot, and `docs/why-not-better-auth-organization.md` is the record of why this model rather than that one — checked against `better-auth@1.7.1` line by line, including where the comparison has been stated wrongly before.
  
  `@pithy-sh/core` gains a manifest-level `seams` field, for a capability that needs a scaffolded module under every configuration rather than under one choice of one option.

### Patch Changes

- Updated dependencies [[`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2), [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2), [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2), [`afc4235`](https://github.com/pithy-sh/pithy/commit/afc4235968d9d6b31470a356da1a95936a6fe98c), [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2)]:
  - @pithy-sh/core@0.6.0
  - @pithy-sh/secrets@0.2.2
  - @pithy-sh/cloudflare@0.2.2
  - @pithy-sh/email@0.3.2
  - @pithy-sh/turnstile@0.2.2

## 0.6.2

### Patch Changes

- Updated dependencies [[`0657549`](https://github.com/pithy-sh/pithy/commit/0657549d250a2f97c591d7ab1336f0e019d72831), [`f254c69`](https://github.com/pithy-sh/pithy/commit/f254c6920976cd0b01a4d97e78291f6ee2344469)]:
  - @pithy-sh/core@0.5.0
  - @pithy-sh/ui-react@0.3.0
  - @pithy-sh/cloudflare@0.2.1
  - @pithy-sh/email@0.3.1
  - @pithy-sh/secrets@0.2.1
  - @pithy-sh/turnstile@0.2.1

## 0.6.1

### Patch Changes

- Updated dependencies [[`a65cc8f`](https://github.com/pithy-sh/pithy/commit/a65cc8f4b55d6ee584e87b2a743b34bc9d4e4465)]:
  - @pithy-sh/ui-react@0.2.0
  - @pithy-sh/core@0.4.1

## 0.6.0

### Minor Changes

- [#556](https://github.com/pithy-sh/pithy/pull/556) [`65d9ba0`](https://github.com/pithy-sh/pithy/commit/65d9ba01ebb3790f744306b3a7e6042212d6c369) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy dev` now authenticates every worker as the account your project claims.
  
  It copied the parent environment wholesale and added only the port table, so `wrangler dev` used whatever `CLOUDFLARE_API_TOKEN` your shell last exported. On a machine with one account that is invisible. On a machine with two, a magic link left through a tenant that does not own the sending domain — five attempts, five failures, and a banner that had just said it was sending for real.
  
  One module now builds the environment of every child that can reach Cloudflare, and `pithy deploy` and the capability host deploys go through it too. A `cloudflare.accountId` your credentials contradict is refused before a worker spawns rather than discovered by a send that fails. When your shell holds credentials for another account, the session says so once and uses the project's. Under `PITHY_OFFLINE` the children are handed no credentials at all.
  
  `runWrangler` and `HostDeployOptions` now take the account as a required argument. Omitting it is a type error, because there is no safe default.
  
  Security: a dev session no longer sends through, or a deploy ship to, whichever Cloudflare account the operator's shell last exported a token for.

### Patch Changes

- Updated dependencies [[`65d9ba0`](https://github.com/pithy-sh/pithy/commit/65d9ba01ebb3790f744306b3a7e6042212d6c369)]:
  - @pithy-sh/email@0.3.0

## 0.5.0

### Minor Changes

- [#553](https://github.com/pithy-sh/pithy/pull/553) [`620748a`](https://github.com/pithy-sh/pithy/commit/620748a514cc2adec656de4cfe79d996801b4dc7) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy secrets ls` lists the secrets your configuration actually uses.
  
  A capability declares its secrets whether or not you use them, and the ones nothing will ever read are no longer listed — a project running Google and GitHub has two OAuth credentials to think about, not four. It marked them *not applicable* before, which was still a line on a checklist and still re-raised a settled question on every run. The count of what was left out is always shown, and `pithy secrets ls --all` brings them back with the reason each one does not apply.

## 0.4.0

### Minor Changes

- [#551](https://github.com/pithy-sh/pithy/pull/551) [`e39d4b1`](https://github.com/pithy-sh/pithy/commit/e39d4b13ebbff956986e93a62f7fbd3f5fd8f810) Thanks [@kingmesal](https://github.com/kingmesal)! - Only a composition decides whether a secret applies, and a config that will not load for a declared environment is a fault `pithy doctor` now raises.
  
  Whether a secret applies is a property of the composition; environments come into it only because a `pithy.config.ts` may gate a provider on `compositionEnvironment()`. An environment whose config *throws* is not a composition — no capabilities, no registry, nothing that could need a value — so it now contributes nothing to the answer instead of contributing *everything applies*. Under "in reach anywhere wins" that non-vote beat every environment that really composed, so one half-configured `prod` switched off the whole of [#541](https://github.com/pithy-sh/pithy/issues/541), silently, on every run. `pithy secrets ls` says which environments its marks were decided from, and doctor reports the config itself under a new `Environment configs:` block — naming the environment, the config's own action, and that every command composing it fails the same way. That one fails the exit.
  
  A project whose config throws for a declared environment exits non-zero from `pithy doctor` where it exited zero before, so a CI gate that calls it will start failing — on a fault that was already there and already breaking every command that composes that environment.

- [#549](https://github.com/pithy-sh/pithy/pull/549) [`ba0f517`](https://github.com/pithy-sh/pithy/commit/ba0f51765d2246f725c3ded6a3f0202443f24713) Thanks [@kingmesal](https://github.com/kingmesal)! - Keeping a worker out of your local dev set is your decision, not the project's.
  
  `pithy dev --app <name> --disable-autostart` stops a worker starting on this branch, on this machine. `--enable-autostart` undoes it. Both write `dev-ports.json` beside the port block and start nothing, so nothing about it is committed or shared. A feature inherits the branch it was cut from, once, and can disagree from then on.
  
  Every worker autostarts now. `dev.autostart` in `pithy.worker.jsonc` is removed and a manifest still carrying it is refused, naming the command that replaces it — delete the key. `--app <name>` still starts a parked worker for one run.

## 0.3.0

### Minor Changes

- [#543](https://github.com/pithy-sh/pithy/pull/543) [`729b46f`](https://github.com/pithy-sh/pithy/commit/729b46f366dadf190da11b67fb9063b20fd42e26) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy dev --list` shows the Workers a run would start, hosts included. `--app` starts only the ones you name. Every Worker autostarts now — set `dev.autostart: false` for one that should not.

- [#544](https://github.com/pithy-sh/pithy/pull/544) [`3e55d2f`](https://github.com/pithy-sh/pithy/commit/3e55d2f467527c5f329b47e81c3d150c701feef9) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy deploy` deploys everything the project deploys, and re-uploads a kit Worker only when it changed.
  
  A capability that owns Workflows ships a Worker of its own, and nothing decided whether it needed redeploying — `deployWorker` resolved the template and shelled `wrangler deploy` unconditionally. That left an adopter's CI two bad options, and both were in use. Run `pithy <capability> provision` on every deploy and you re-upload an unchanged Worker, version the script hosting your durable jobs, and pay a full provisioning pass — buckets, namespaces, databases, secrets, Email Routing rules — on every push to main. Leave it out and the Worker goes stale silently: it has no request and no access to `pithy.config.ts`, so its configuration is stamped into its vars at provision time. Edit a theme, fix a translation, move a base URL, and `pithy deploy` ships it to your Worker while the kit's keeps sending the old one. Nothing fails, and `pithy doctor` does not catch it — the `Settings:` tier validates the project's own files against the capability's schema, never the deployed Worker.
  
  Over-deploying is wasteful and loud. Under-deploying is free and silent.
  
  Every kit Worker now carries `PITHY_DEPLOY_STAMP` — the deployed package version and a hash of the resolved config, written inside the config wrangler deploys, so the bundle and its stamp land in one operation and the stamp cannot claim a deploy that did not happen. Two inputs because they answer different questions: a kit upgrade moves the version, a theme edit moves only the hash, and the config half is the silent one. The hash sorts keys recursively before serializing and excludes the stamp var from its own input.
  
  **When in doubt, deploy.** No stamp, an unreadable stamp, no Worker, an unreachable account, a package whose version cannot be read — every one of them deploys, each with its own reason on the row. A false redeploy costs seconds; a false skip is silent, so the gate can never stop a deploy for a reason nobody can see. Worst case it degrades to the old behavior.
  
  The gate lives in the shared deploy path, so `pithy <capability> provision` inherits it with no flag — and on a first provision there is no stamp, so it deploys. `pithy deploy` now covers both sets by default, with `--apps`, `--kit` and `--force`, as two named steps so CI gets separate exit codes and a failure that says which half broke. Your Workers are never gated: your code is the thing that changed. There is no `--if-changed` in any spelling — a flag that can only ever be true is one somebody eventually leaves off believing it does something.
  
  **In `dev` the kit's Workers run locally under `pithy dev`, so `pithy deploy --env dev` ships your Workers and says so.** `domains` has no `dev` key by design, `pithy <capability> provision` excludes `dev` by refusal, and the Worker that would run there is materialized by `pithy dev` — so there is nothing to deploy and nothing to gate. Narrowing *to* the kit half in dev is refused rather than quietly doing nothing.
  
  Deploying is still not provisioning: `pithy deploy --kit` creates nothing. And a project whose `apps/<name>/pithy.config.ts` will not load now fails the run by name — its capabilities are invisible, so its Workers would silently not ship, which is the staleness this closes arriving one level up.

### Patch Changes

- [#544](https://github.com/pithy-sh/pithy/pull/544) [`3e55d2f`](https://github.com/pithy-sh/pithy/commit/3e55d2f467527c5f329b47e81c3d150c701feef9) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy doctor` reports two Workers holding different versions of one capability.
  
  Capabilities are per Worker, so one can be installed at the project root or under `apps/<name>/node_modules`. With no root copy and two Workers each holding their own at different versions, resolution takes the first match in directory order — so `pithy payments provision` acting for `apps/api` builds its plan from api's manifest and loads admin's package, and exits 0.
  
  A project's Workers should never be out of sync on a capability. The state is reachable all the same, nothing refuses it, and until now nothing said so.
  
  The `capabilities:` section names each one, the Workers that disagree, and the version each resolves to — read from the resolved package's own manifest, never from a range, so the report names what would actually load. It does not fail the check: an unreachable capability does, because every `pithy <capability>` command for it refuses today, but skew refuses nothing and a hard failure would redden `doctor` for a project legitimately mid-upgrade with one Worker bumped ahead of another.

- [#546](https://github.com/pithy-sh/pithy/pull/546) [`caab3fa`](https://github.com/pithy-sh/pithy/commit/caab3fab1c08b7f4b8f515c03d7d58e08e4f7bae) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy secrets ls` and `pithy doctor` stop asking for credentials the configuration has turned off.
  
  One `doctor` run contradicted itself: it reported `SUPPORT_BUCKET (r2) declined in pithy.config.ts — Attachments are off, so nothing would ever be written to it`, and then asked for the R2 credential whose only purpose is reaching that bucket. Elsewhere it listed Apple and Facebook credentials for a project whose auth composes Google and GitHub and nothing else.
  
  The list reads as a checklist, so an operator could not tell *not yet done* from *will never apply*, and every run re-raised the same settled questions. The prose softened it — *"fine to leave until you need it"* — but softening a line is not the same as not printing it, and *until you need it* is wrong for a credential the configuration has already refused. A report that lists things which cannot matter trains the reader to skim, which is what a bring-up checklist must not do.
  
  A capability now declares which of its secrets its own configuration has put out of reach, and both surfaces read it. `auth` names a provider that is not enabled; `support` reuses the predicate that already suppresses the bucket binding, so the three settings behind it cannot drift from the credential; `payments` names the case where every rail is off.
  
  **A credential is only hidden when nothing can reach it, and that question is asked per environment.** A provider gated on `compositionEnvironment() === "prod"` reads as disabled to a CLI that composes once with no environment stamped — so the fix, written naively, hides the credential production needs and drops it from the outstanding work. Applicability is therefore resolved once per declared environment and unioned: in reach anywhere is in reach. A configuration that will not load contributes a permissive answer rather than being skipped, because skipping narrows toward hiding.
  
  The per-stanza check keeps its own answer. Where one Worker declines a binding and another does not, the credential is still outstanding for the second and silent for the first — a project-wide union alone would have printed, under the first Worker's own decline, a finding it could never close.

- [#544](https://github.com/pithy-sh/pithy/pull/544) [`3e55d2f`](https://github.com/pithy-sh/pithy/commit/3e55d2f467527c5f329b47e81c3d150c701feef9) Thanks [@kingmesal](https://github.com/kingmesal)! - A shared `@pithy-sh/*` package is a `peerDependency`, so a project cannot end up holding two copies of one.
  
  `@pithy-sh/core` was a plain `dependency` of every capability. Its types cross every seam, so an adopter who ends up with two copies gets `Type 'X' is not assignable to type 'X'` across their whole Worker — from a dependency graph that is, by every declared range, entirely valid.
  
  The 2026-09-10 release bumped eight packages to `core ^0.3.1`. Seven others still declared `^0.3.0`, which **accepts** 0.3.1 — but a lockfile records resolutions, and bun does not move one it already holds. A plain `bun install` after bumping the ranges left `auth`, `payments`, `email`, `audit`, `support`, `testers` and `turnstile` on `core@0.3.0` while the app resolved `0.3.1`. An isolated linker gives each package its own `node_modules`, so those copies never appear at the path anyone would look at: `node_modules/@pithy-sh/core/package.json` reported `0.3.1` and the upgrade looked like it had landed. Then the build failed 404 times, naming APIs that exist — `Property 'enqueue' does not exist on type 'Capability<…>'` — because there were two `Capability` declarations, two Hono env types, and two of every schema type that crosses a seam.
  
  **`@pithy-sh/secrets` is worse, because its split is a runtime fault rather than a compile-time one.** `sharedSecretsStore` holds its configuration in a module-level `let`, and `configureSharedSecrets()` sets it on the instance the caller imported. With two copies the `secrets` capability configures one and every capability that reads a secret holds the other. Reproduced on a dev server with a present, well-formed Google credential: `POST /auth/sign-in/social` → 500, `{"code":"core/internal","message":"The shared secrets accessor is not configured."}`. The payload's `detail` says `configureSharedSecrets was never called` and `clientError` strips `detail` — correctly; that is the security boundary — so the operator reads *not configured* about a capability they had composed, and a UI rendered it as *"Google didn't answer"*, naming a service never contacted.
  
  **`@pithy-sh/core` carries the same hazard, and its symptom points somewhere else again.** `capability/composition.ts` holds `let composed` in a module-level binding: `createBackend` writes it through `recordComposition` after every `compose` hook, and `composedCapabilities()` reads it. Split `core` and the backend records into one instance while a Workflow reads the other, finds `null`, and refuses with `This job could not reach the application's capabilities.` — action: `Export the Workflow class from the same worker entrypoint that calls createBackend.` That is entrypoint wiring, and it is not the cause. The function's own comment already warns about the confusion a missing answer creates here: an empty one would be *"indistinguishable from 'no backend was assembled' — two very different things to tell somebody reading a log at 3am."* A duplicated module walks straight into the ambiguity the code anticipated.
  
  So two packages carry state a split turns into a runtime fault, and both are packages every adopter composes.
  
  Re-releasing the dependents fixes neither: `^0.3.0` already accepts 0.3.1, and an adopter's lockfile holding `auth@0.1.6` keeps its resolution whatever `auth@0.1.7` declares. Bun offers no dedupe — measured on 1.3.14, `bun pm dedupe` does not exist, and `bun update @pithy-sh/core` and `bun update --force` both leave the split — so every adopter's remaining options were a permanent `overrides` line or deleting the lockfile.
  
  **A `dependency` is the kit saying *I need some copy of this*. A `peerDependency` is the kit saying *you and I must share one*, which is the true statement and the one every package manager acts on.** `@pithy-sh/core` is now a peer of every package that imports it; `@pithy-sh/secrets`, `@pithy-sh/email`, `@pithy-sh/storage`, `@pithy-sh/turnstile` and `@pithy-sh/cloudflare` are peers of the packages that import them. npm, pnpm and bun install a peer once, at the top, where the adopter's own import finds it too, and the split stops being a resolution somebody has to notice.
  
  **`pithy add <capability>` declares the peers on the Worker that composes it.** It already did this for `zod`, `kysely` and `hono`; it skipped anything under `@pithy-sh/*` on the reasoning that a kit peer is a *prerequisite capability* the adopter composes on their own terms. That was true only while every kit peer happened to be optional. The skip is now `peerDependenciesMeta.optional` alone, which says both things at once: an optional peer — React, or a composed capability like `@pithy-sh/auth` under `@pithy-sh/support` — is still left to `pithy add`, and a required one arrives with the capability that needs it.
  
  Two packages turned out to declare a kit dependency they never import. `@pithy-sh/audit` declared `@pithy-sh/cloudflare` and reaches it from no source at all — four doc comments, and `resolveActor` deliberately declares the slices it needs *structurally* so it does not have to. `@pithy-sh/vector` declared `@pithy-sh/cloudflare` for one integration test, and `@pithy-sh/secrets` for nothing. Both are gone; the test-only one is a `devDependency`.
  
  **Two gates hold it.** `ci/kitPeerDeps.test.ts` derives the rule from the imports rather than from a list — a package that imports a kit package peers it, one that does not, does not, both directions — and pins the range shape (`^` the version that package is at, agreed by every declarer), the `workspace:*` devDependency each needs to build itself, and the exact set of peers that may be optional. It also holds `pithy init`'s starter Worker to declaring every required peer of every kit package it declares. Beside it, `ci/kitCopies.ts` walks the resolved tree and fails on any `@pithy-sh/*` that resolves to two directories — identity is `realpath`, so an isolated linker's forest of symlinks reads as the one module it is, and two copies at the same version still count as two, because module state is per instance.
  
  `@pithy-sh/cli` keeps plain `dependencies`, and that is a decision rather than an omission. Nothing composes it: no adopter imports it, no `Capability` of its making crosses into a Worker, and its types appear in nobody's build — a peer exists to force one shared copy between a library and the graph it is composed into, and a bin is not in one. `pithy init` also runs in a directory with no project, where a peer is unmet by construction, and a globally installed `pithy` has no adopter graph to be hoisted into; peering would make the CLI's behavior depend on how it was installed. The CLI reading its own copy of `@pithy-sh/secrets` and `@pithy-sh/email` while an adopter's Worker reads theirs is a separate, known defect with a separate fix — a project-based loader, not a peer range.
  
  Whether `sharedSecretsStore`'s configuration should be module state at all is left open. One copy makes this instance of it correct; state reachable only through one module instance is fragile in any bundler that decides to duplicate, and that is its own question.
- Updated dependencies [[`caab3fa`](https://github.com/pithy-sh/pithy/commit/caab3fab1c08b7f4b8f515c03d7d58e08e4f7bae), [`3e55d2f`](https://github.com/pithy-sh/pithy/commit/3e55d2f467527c5f329b47e81c3d150c701feef9), [`3e55d2f`](https://github.com/pithy-sh/pithy/commit/3e55d2f467527c5f329b47e81c3d150c701feef9), [`3e55d2f`](https://github.com/pithy-sh/pithy/commit/3e55d2f467527c5f329b47e81c3d150c701feef9)]:
  - @pithy-sh/core@0.4.0
  - @pithy-sh/cloudflare@0.2.0
  - @pithy-sh/email@0.2.0
  - @pithy-sh/secrets@0.2.0
  - @pithy-sh/turnstile@0.2.0

## 0.2.3

### Patch Changes

- [#540](https://github.com/pithy-sh/pithy/pull/540) [`231b726`](https://github.com/pithy-sh/pithy/commit/231b72603b284c139e00eab92a52af34a7e86bd3) Thanks [@kingmesal](https://github.com/kingmesal)! - A globally installed `pithy` resolves capabilities against the project, not against itself.
  
  `pithy payments provision` on a project with `@pithy-sh/payments` installed, composed in `pithy.config.ts`, and typechecking against it answered *"The payments capability is not installed. Run `pithy add payments`."* Both halves of that sentence were wrong, and the action was the worse one: `pithy add` scaffolds into `pithy.config.ts`, so an adopter who trusted it rewrote a hand-built configuration to work around a resolution bug.
  
  Every capability module was reached with a bare specifier — `import("@pithy-sh/payments/src/capability")` — and a bare specifier in ESM resolves relative to the **importing module**. So the CLI read the project's config, learned which capabilities the project composes, and then asked its own `node_modules` about them. The split was exactly the CLI's own dependency list: a global install could provision `email`, `secrets` and `turnstile` and nothing else. A local install worked only by accident of location, because `<project>/node_modules/.bin/pithy` starts inside the project.
  
  The quieter half was the packages that *did* resolve, to the CLI's copies. A global cli 0.2.2 ran `@pithy-sh/email@0.1.7`'s resolver against a project pinned to `0.1.6`, silently, because every brand check in the kit is structural and structure did not change; what drifted was resolver behavior and the contents of the Worker that got deployed. `project/kitSource.ts` had the same defect with no error at all — `import.meta.resolve` returned a real, existing path to the CLI's own copy of a host worker, so `pithy <capability> provision` under a global CLI deployed the CLI's worker under the adopter's name.
  
  Fifteen files carried it, three more than the issue's own survey found. Every one now resolves from the project root the config was read from, through one resolver (`project/kitResolve.ts`), and `ci/kitResolution.test.ts` holds the property as a set in both directions: a bare `@pithy-sh` import under `packages/cli/src` either goes through that resolver or is written down there with its reason. The only sites written down are `@pithy-sh/cloudflare`, which is not a capability — no manifest, no catalog entry, no `pithy add cloudflare` — and which an adopter's project therefore never installs.
  
  `pithy` no longer says "not installed" about a package that is in the project's `node_modules`, and never prints `pithy add` for one. An installed package that will not load names `bun install` and the package to upgrade instead — the remedy that can work — and a resolver error carrying an absolute path is reported as an incomplete install rather than interpolated into the remedy.
  
  Two checks stop lying as a result. `pithy doctor`'s binding-scope check reads a capability's resource namer through a guarded import specifically so it answers under version skew — *a newer CLI beside an older `@pithy-sh/email`* — and reading it from the CLI made it compare the CLI's answer with the CLI's answer, going quiet on exactly the installs that have a split. And CLI audit resolved `@pithy-sh/audit`, a `devDependency` that a published tarball does not ship, so a global install recorded **nothing** for every project composing `audit` — no message, no exit code, and a security-relevant action with an audit trail the adopter believed was on.
  
  **A capability installed under the Worker that composes it is reached, not refused.** The first pass read "the project" as one directory, which left the issue's own sentence reproducible in the layout the kit tells adopters to adopt: capabilities are per Worker, `apps/api/pithy.config.ts` is imported by path so its own imports resolve from `apps/api/`, and a package manager that does not hoist — pnpm's default — installs the package exactly there. Against that project `pithy payments provision` still answered *"The payments capability is not installed. Run `pithy add payments`"* while the Worker beside it loaded the package without complaint. Resolution now looks along the project root's chain and then in each Worker's own `node_modules`; the root still wins where it has a copy, so every project that resolved before resolves to the identical file and the only change is that a refusal became an answer. It reaches the same two places `composedManifests` does for manifests ([#507](https://github.com/pithy-sh/pithy/issues/507)) and ranks them the other way round, deliberately: that function is asked about one Worker and can let it win, and a `pithy <capability>` command has no Worker in hand.
  
  `pithy doctor`'s `capabilities:` section is left with the case no lookup can fix — a capability the project composes and has not installed anywhere — which is the one state `pithy add <capability>` is for, and which nothing else in the report notices: a capability with no manifest contributes no binding to check and no config option to read, so it reads as health until the next command refuses.

- [#540](https://github.com/pithy-sh/pithy/pull/540) [`231b726`](https://github.com/pithy-sh/pithy/commit/231b72603b284c139e00eab92a52af34a7e86bd3) Thanks [@kingmesal](https://github.com/kingmesal)! - A Cloudflare refusal says what Cloudflare said, and what to do about it.
  
  Every v4 endpoint answers a failure with `{ success: false, errors: [{ code, message, documentation_url }] }`, and Pithy projected none of it. A token missing one product's grant, a revoked token, a token pointed at the wrong account and an outage all rendered as the same sentence: the operation, a period, nothing else. The refusal now carries Cloudflare's own code, sentence and docs link on the problem line, marked with `Cloudflare said:`, and — only where Cloudflare's own code says the credentials failed — one action line naming the three things that produce it.
  
  The code is the discriminator, not the status. Cloudflare answers `10000` under 400, 401 and 403 depending on the endpoint, so keying on 403 would have missed the refusal that raised this. The converse is just as wrong and shipped first: a 403 is also how Cloudflare answers `10021 Script startup exceeded CPU limit`, and "add Account → Workers Scripts to it" changes nothing about a CPU limit. Where Cloudflare named any code, the codes decide; only a body-less throw falls back to the status.
  
  The action names three remedies because the refusal separates none of them. It named two for one round — "reaches other Cloudflare products" → add the grant, "reaches none" → replace the token — which excluded the wrong account by construction: a token in the wrong account reaches plenty in *its* account, so the operator was told to add a grant they already held.
  
  One place words a refusal, and `client/refusalSites.test.ts` is what makes that a fact rather than a memory. Five paths were composing their own, not the one the first round named: `mintToken`, the Stream direct upload, `CloudflareBuildsManager`, and two live-integration helpers. `mintToken` was the costly one — `pithy token mint` is where an under-scoped bootstrap token is refused first, and on the identical 401 body it printed `Failed to mint account token 'pithy-prod-deploy'.` and stopped. A hand-built `PithyError` is also invisible to `cloudflareRequest`'s wrapper, which opens `if (error instanceof PithyError) throw error` — so it could not be repaired from one place afterwards.
  
  A call that ran out of time is `core/upstream_timeout` (504), the code CLAUDE.md §Errors asks for, and no longer a 502. The split is a fact a caller acts on: a 502 says Cloudflare answered and refused, so the same call refuses again; a 504 says nobody answered, so it may succeed — and may already have been applied. `@pithy-sh/media`'s enrichment policy retries the new code, so a Stream timeout does not become terminal on the day it acquires its own name.
  
  **A `message` is one line, and the answer is marked with a word rather than an indent.** The first cut of this made the refusal a small document — problem line, `errors[]` indented beneath, action last — which reads beautifully in a terminal and is unencodable everywhere else. The newline is a *field separator*: `renderTerminal` uses it for the action line, and a durable Workflow step uses it to carry a terminal throw's remedy across the boundary in the one string the engine records. So a Cloudflare refusal raised inside a `classifiedSteps` step — the secrets rotation write-back, media's Stream reads, payments' reconcile — was declined whole by the step reader, and the operator got `core/workflow_failed` 500, "The Workflow instance failed.", on exactly the failure this issue exists to explain. Upstream text is still flattened before it is measured, for the same reason it always was: an unindented line at the bottom of an error reads as the remedy, and upstream text does not get to write Pithy's remedy. The composed sentence is bounded by the step channel's own limit, so a refusal survives the boundary it has to cross. The encoder is total now too — it flattens and truncates rather than writing something its reader declines — so no future writer can lose the whole channel by handing it a shape.
  
  **A timed-out call is detected off what the producers actually throw.** The 504 branch shipped reading `error.name` and `error.code`, and neither producer sets either: the SDK's `APIConnectionTimeoutError` assigns no `name` at all (`name` is `"Error"`, `code` is `undefined`, and the class name is its only marker), and `fetch` rejects a connect timeout with `TypeError: fetch failed` and puts undici's `UND_ERR_CONNECT_TIMEOUT` one level down on `cause`. So the branch could not fire for either, every real timeout classified as `cloudflare/request_failed`, and `@pithy-sh/secrets`' rotation — which retries `core/upstream_timeout` and refuses that — called the most retryable failure it has permanent. The predicate now reads the class name as well as `name`, walks the `cause` chain, and treats a throw carrying a status as an answer whatever is underneath it. Its fixtures come off a real SDK client against a real dead socket rather than out of an `Object.assign`.
  
  **The permission hint is on the call that refuses first.** `pithy token mint` is `rollToken → findTokenByName → listTokens`, then `listPermissionGroups`, and only then the mint, all on the same credential — so a hint attached to the mint alone was one the operator never reached. Every account-token endpoint carries it now, and the 403 on `tokens.create` keeps its own diagnosis *and* Cloudflare's answer with it, instead of trading one for the other.
  
  A Spanish reader gets the answer too. `cloudflareRefusal` is the first throw site in the kit to pass `params`, which falsified a premise three files were written against — that none did, so no locale could name a placeholder. `core`'s `GUARANTEED_ERROR_PARAMS` is the declaration a call could not be: the names a code supplies on **every** path, degraded ones included. `apiAnswer` is the first, it carries its own separator so one sentence closes correctly with an answer and without, and `@pithy-sh/i18n`'s gate now holds a locale to the declaration in both directions instead of banning placeholders outright. The declaration is a promise about *throws*, so the throws are gated too: the refusal class supplies the guarantee structurally, and a code recovered off a step boundary — where `params` cannot travel — re-raises with the guaranteed names empty rather than leaving a Spanish reader the literal `{apiAnswer}`.

- [#540](https://github.com/pithy-sh/pithy/pull/540) [`231b726`](https://github.com/pithy-sh/pithy/commit/231b72603b284c139e00eab92a52af34a7e86bd3) Thanks [@kingmesal](https://github.com/kingmesal)! - A `json` secret has two stored forms, `pithy turnstile provision` wrote one of them into the other's destination, and a value its own registry refuses is now refused at the write.
  
  `turnstile provision` serialized the widget secret once and handed the same string to both destinations. One of them wanted it. The dev secrets file did not: it states a `json` secret's **own structure**, so what landed there was a JSON string containing JSON — and `TurnstileSecrets` is a `z.strictObject`, which refuses a string at the root. The writer exited 0 and printed `Test secret wired for dev and staging.`; the refusal arrived at the next `pithy doctor`, as *Secret 'turnstile-secret-keys' … failed validation at version '1'*, on a day unconnected to the run that caused it.
  
  **The fix is not "drop a `JSON.stringify`", and reading it that way would break the other two writes.** The two stores have opposite conventions, and both are correct for what reads them. A D1 row and a Secrets Store entry hold the **canonical string**: `validateSecretValue` produces it on the way in, `parseValue` does `JSON.parse` and *then* `schema.safeParse` on the way out. The dev secrets file holds the **structure**: `storedVersion` hands the value straight to `schema.safeParse` with no parse first, because that file is hand-edited and an adopter should write real JSON rather than an escaped string inside a string. `storedSecretValue` is the one conversion between them. So the secret now crosses the provisioning seam as a `TurnstileSecrets` object and each destination encodes for itself — which leaves no encoding for a writer to guess at, and is why the change is in the seam rather than at three call sites.
  
  **Only dev was ever affected.** Staging and production hold the canonical string, which is exactly what their store takes and what the middleware reads back; the original report could not check the runtime read path and assumed the worst, and the worst was not the case. Nothing in a deployed environment needs repairing on account of this.
  
  **If a managed secret was deleted anyway, a re-provision will not put it back — and it will say `Done.`** `ensureProductionWidget` reuses the production widget by name, Cloudflare never returns an existing widget's secret, so `productionSecretWritten` is false and the production write is skipped. The run prints the line about widgets that already existed, and that line is the whole of the warning. Per environment: **dev** and **staging** come back from `pithy turnstile provision` alone, because both are wired with Cloudflare's published test pair and can be recomposed from nothing (dev's entry is `replace`d, then seeded by the next `pithy dev`). **Production** cannot be, and has two ways back: copy the widget's secret key from the Turnstile dashboard and pipe `{"visible":{"key":"…"}}` — the modes your config enables — into `pithy secrets create turnstile-secret-keys --env prod`, which keeps the sitekey and needs no redeploy; or run `pithy turnstile deprovision` then `pithy turnstile provision`, which recreates the widget with a **new sitekey** and therefore needs the front-end rebuilt with it.
  
  **And a value its own registry refuses now fails at the write, on both forms.** `initialDevSecret` is the composer every dev-file writer goes through and it holds the registry entry, so it runs the check `storedVersion` would have run later — the same schema, at the moment there is still something to fix. `CloudflareTurnstileProvisioner.writeManagedSecret` goes through `validateSecretValue`, the CLI-side validator `pithy secrets create` has always used and this writer alone skipped; the manager Workflow cannot be the validator, because a brand-new secret's registry entry is bundled into no deployed manager yet. Had either existed, this would have been a failed command the first time `turnstile provision` ran anywhere.
  
  The convention itself is written down now, in `dev/devSecretsFile.ts` beside the rule it belongs to, and pinned by a test that states both forms together and asserts each destination refuses the other's. Three write sites shipped this because the two halves were true in separate files and nothing joined them.
  
  The tests assert the stored value **as stored**. The coverage this replaces compared `writeDev`'s argument against `JSON.stringify({ visible: … })` — content, not encoding — so it passed over a value serialized twice and would have passed over one serialized once. A `JSON.parse` in an assertion is the test doing the work the reader will not do.

- [#540](https://github.com/pithy-sh/pithy/pull/540) [`231b726`](https://github.com/pithy-sh/pithy/commit/231b72603b284c139e00eab92a52af34a7e86bd3) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy doctor` reports a capability it cannot reach, and stops calling Cloudflare reachable for products it never asked about.
  
  Two follow-ons from the `pithy-sh/dashboard` bring-up on cli 0.2.2, both in the command an adopter runs *because* something is wrong.
  
  **A capability the project composes that the CLI cannot resolve is now a `capabilities:` section in `Project health`.** A Worker's `pithy.config.ts` is imported by path, so its own imports resolve from `apps/<name>/`; every `pithy <capability> …` command resolves the same package from the **project root**. Those are two questions, and a project can pass the first and fail the second — install a capability under `apps/api/node_modules` alone, which is what "capabilities are per Worker" invites and what a package manager that does not hoist produces on its own, and the composition is perfect while every command that reaches into it refuses. Nothing said so: the refusal arrived one command at a time, in the sentence [#533](https://github.com/pithy-sh/pithy/issues/533) was reported about, and the report the adopter turned to next was green. The section names the package, names where it *is* — `installed under apps/api/node_modules` — and names the one edit, which is the root `package.json` and never `pithy add`. It fails the exit, on the standard `manifests:` is held to: the fault is established from this project's own files, and a capability nothing can reach is also a capability contributing no manifest to the root scan and no drift to any Worker's checks. It compares packages and never modules, and only capabilities the catalog names, so a capability you wrote yourself is never reported as a missing `@pithy-sh/` package.
  
  **The `Cloudflare:` line says what it checked.** It read `reachable (token active)`, and a bring-up took that as a green light on a token that could not reach Turnstile at all — learning the truth from `pithy turnstile provision`, after the account, the token and the config had each been ruled out in turn. The probe is two calls, verify the token and list the account's permission groups, and both are Account → API Tokens; Turnstile, D1, KV, R2, Vectorize, Workers AI, Email and Workers are never touched. The line is now `token active; checked: API tokens — no other product was reached`.
  
  It was narrowed rather than widened, deliberately. The per-product probe available is a *read* — Turnstile's lists widgets — so a token holding Turnstile Read and not Edit would pass every one and still be refused by `provision`, under a line that had just said the product was checked: the same overclaim one level down, and a worse one for looking checked. The set is not derivable either, since `@pithy-sh/turnstile` declares no bindings at all — it is provisioned over REST and consumed as a secret — so the one product this was reported about is exactly the one a binding-derived list omits. A grant a command actually needs is a capability's own account-tier settings check, which knows what the grant has to *do* and runs against the credentials this line has already resolved.
- Updated dependencies [[`231b726`](https://github.com/pithy-sh/pithy/commit/231b72603b284c139e00eab92a52af34a7e86bd3), [`231b726`](https://github.com/pithy-sh/pithy/commit/231b72603b284c139e00eab92a52af34a7e86bd3)]:
  - @pithy-sh/cloudflare@0.1.7
  - @pithy-sh/core@0.3.1
  - @pithy-sh/turnstile@0.1.7
  - @pithy-sh/secrets@0.1.7

## 0.2.2

### Patch Changes

- [#531](https://github.com/pithy-sh/pithy/pull/531) [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5) Thanks [@kingmesal](https://github.com/kingmesal)! - Capability provisioning skips an environment that has no app database, and says which and why.
  
  `pithy email provision` loaded every declared environment and threw on the first whose app `DB` binding had no `database_id`. So a deliberately staging-only bring-up failed part way through, naming production — after the suppression database and staging's worker already existed. The operator then had to work out from the Cloudflare account what had happened, and the remedy the refusal named was to provision production, which is not what they were doing.
  
  Six commands carried that closure, copied word for word: `email`, `media`, `payments`, `storage`, `support`, `testers`. They are one call to `environmentReadiness` now, made once from one read, before anything is created — and that read is of **the app worker's** `wrangler.jsonc` in all six. Four of them read `<root>/wrangler.jsonc`, a file a Pithy project has never had: every deployable Worker lives in `apps/<name>/` with its own config, and there is no root Worker. So `pithy media`, `payments`, `storage` and `testers` each died on a missing file before reaching the partition, the skip, the report or the exit code. They resolve the Worker the way `email` and `support` already did, and each takes the same `--worker` flag for a project that has several. The Workflow bindings `payments`, `storage` and `testers` write on the way out — `PAYMENTS_RECONCILE`, the storage sweep, `TESTERS_DAILY` — land in that same file rather than in a root config nothing loads. An id that is present but empty counts as unprovisioned, because `""` is what a half-written `wrangler.jsonc` holds. An unready environment is **skipped** — never fatal — and every skip names why and the command that resolves it, in text and in `--json` alike. A skip is the third outcome and never renders as a success, because a report that cannot tell *deployed* from *skipped* cannot answer *did production get its email worker*.
  
  `pithy vector` had the same root-file defect and none of the fan-out, so it needed the routing correction and not the skip. It read `<root>/wrangler.jsonc` three times — the app database id, the `VECTOR_PROVISIONED` drift record, and the `vectorize` and `workflows` bindings — so every subcommand was unusable in every scaffolded project, and it died on a raw `ENOENT` rather than on a `PithyError` naming the remedy. All three now resolve the app Worker and take `--worker`. The refusal stays a refusal: every `pithy vector` subcommand takes a required `--env`, so there is one environment for it to be about and nothing to skip past. The rule that keeps it true is quantified over the whole commands directory now — **no command reads a `wrangler.jsonc` at the project root** — rather than over the six, which is how `vector`'s exclusion from the skip was read as an exclusion from the routing.
  
  That refusal is a *preflight* now, which is what the documentation always said it was and what the code never did. It lived in the closure the provisioner calls from `deployWorker` — the last step — so `pithy vector provision` refused after the index and every metadata index on it had been created, and `pithy vector reset --env prod` refused after the production index had been **deleted and rebuilt empty**. A reset confirmation authorizes a reset, not a half of one, and `--confirm-reset` is no substitute for the order being right. The app database id is read where the project name and the credentials are read, before a single Cloudflare call, so a refused run creates nothing, deletes nothing and starts nothing. `reprocess` never ran the check at all — it deploys nothing, so the closure was never called and an unready environment reached Workflow dispatch; it is gated on the same read now, which refuses only environments whose dispatch would have failed anyway, and refuses them by naming the Worker and the remedy rather than by way of a Cloudflare 404. The assertion that holds it is the call log of a recording Cloudflare double, not an exit code: the old code exited 1 too, having already deleted the index. One more refusal moved with it — an index name that will not fit Vectorize's 64 is computed for every configured index before the first create or delete, so one unnameable index no longer costs the ones ahead of it in the config their vectors.
  
  Project-global resources are still created on the first run however many environments skip: the email suppression database and the support bucket are one per project and must not wait for production. The two Email Routing rules now wait for the first host instead — a rule made over a run that deployed nothing starts delivering real mail to a handler that is not there.
  
  Exit codes say what happened. Zero when at least one environment was provisioned, whatever else was skipped; **non-zero when every environment was skipped**, naming each, because reporting success for a run that did nothing is the failure mode this change would otherwise introduce. Under `--json` the per-environment line is written to stdout first, so the structure survives the refusal that follows it on stderr.
  
  `pithy secrets provision` is untouched and stays that way. It creates each environment's database rather than reading one, and it is step 1 of any bring-up — a regression test pins that it still spans every declared environment, with no readiness input and no skip field.

- [#531](https://github.com/pithy-sh/pithy/pull/531) [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5) Thanks [@kingmesal](https://github.com/kingmesal)! - A binding says whether its resource belongs to the project or to the environment.
  
  `BindingSpec` carried `type`, `name`, `optional`, `className`, `classModule`, `job`, `service` and `remote`, and no way to say that one resource serves the whole project. So `pithy add email` wrote three per-environment suppression databases — `<project>-dev-`, `<project>-staging-`, `<project>-prod-email-suppressions` — where `@pithy-sh/email` requires exactly one, "bound identically in every environment", named `<project>-global-email-suppressions`. `pithy email provision` created that one. The app Worker and the email Worker then read different suppression lists, and **an unsubscribe recorded on one was invisible to the other**.
  
  `SECRETS` sits one line from `EMAIL_SUPPRESSIONS` in the same env and is genuinely per-environment, so the two cannot be told apart by convention. The distinction is declarable now: `scope: "environment" | "global"` and `resource` — the `<thing>` segment where it is not the binding name — on the manifest, refused on any kind that provisions no resource. `@pithy-sh/email` declares `EMAIL_SUPPRESSIONS` global; `@pithy-sh/support` declares `SUPPORT_BUCKET` global and its resource `support`, which is the name that command has always created.
  
  One composer reads it. `pithy add`, `pithy provision`, and each capability's own provisioner compose the name through the same expression, so the resource has one name rather than two writers of it — and a whole-repo gate now holds every provisionable binding in every shipped manifest against the capability that names it, at a four-character project name and at the longest one a config may declare.
  
  **Upgrading an existing project: copy the data across first, then run `pithy provision --env <env>`, once per declared environment.** That order is the whole of it, and the reverse loses data. The per-environment resource is the one that has been in use: `EMAIL_SUPPRESSIONS` and `SUPPORT_BUCKET` are both bound in the **app** Worker's env, so the unsubscribe callback wrote every suppression into the per-environment database and every attachment and raw message went into the per-environment bucket. The project-global one — the one `pithy email provision` and `pithy support provision` create — is the empty side of the split, and `pithy support deprovision --storage` has been deleting *that* one while the correspondence stayed on the account.
  
  So the loss is at the repoint, not at a delete. An unsubscribed recipient starts receiving mail again the moment the app reads a database that never heard about them. The bucket is the same shape with one more address in it: `SUPPORT_BUCKET` is write-only — every read is a presigned URL signed against `support-r2-credentials` — so the repoint moves the writes and every attachment stored afterwards 404s, while what is already there stays readable until the secret moves and unreachable once it does. Nothing is deleted, and nothing is put back by re-running anything.
  
  There is no safe automatic path and Pithy does not invent one: a cross-resource copy under your credentials is not something a diagnostic does on your behalf, and for R2 it is an S3-protocol job a Cloudflare API token cannot reach at all. The order is: make the destination if it is not there yet (`pithy email provision`, `pithy support provision` — doctor reads files and never reaches your account, so it cannot know whether either has run, and skipping this leaves you live on a resource `pithy provision` created empty seconds earlier); copy the data in; provision; and for `SUPPORT_BUCKET`, `pithy secrets update support-r2-credentials --env <env>` beside it. The old resources are left exactly where they are until you delete them yourself. The top-level `dev` stanza is unreachable by `provision`, which writes `env.<stanza>` and never `dev`, and keeps its old name; it is inert, because wrangler keys a local database on the binding when the entry carries no `database_id`. Nothing rewrites it, and nothing needs to.
  
  **The D1 copy is not an export piped into an import, and the terminal no longer pretends it is.** `wrangler d1` defaults to **local**: run without `--remote` the export reads `.wrangler/state`, prints `Done!`, and exits 0, so the repoint on the next line goes in underneath an operator who believes production was copied. With `--remote` the pair still cannot work — the dump carries `pithy_migrations`, `pithy_migrations_owner`, `sqlite_sequence` and an explicit `id` per row, all of which the destination already holds because `pithy email provision` created and migrated it, so the execute aborts transactionally on the first `UNIQUE constraint failed` and copies nothing. What works is narrow: a `--remote --table pithy_email_suppressions --no-schema` export whose `id` column is dropped and whose statements carry an `ON CONFLICT(email) DO UPDATE … WHERE` clause, because both environments allocated ids from 1 and `email` is unique. That last step is a text edit rather than a command, so the report prints the URL of the section carrying the verified sequence — `pithy.sh/docs/cli/commands/doctor#carrying-the-data-across` — instead of a command it cannot stand behind, and a URL rather than a repository path because `docs/` is not in the published package. The clause is also what settles which row wins: one address suppressed in two environments is two rows that merge into one, and it keeps the earlier row unless one expires and the other does not, because a permanent suppression is never replaced by a temporary one. In practice that means the date — every suppression the kit itself writes is permanent, so two rows you actually find in two environments agree on the expiry test and the decision falls to `created_at`; the expiry rules are there for a `manual` block written through the control-plane route. "Do not email this person again" is not a fact to settle by whichever export ran first, which is what `INSERT OR IGNORE` would have done.
  
  **Repointing `SUPPORT_BUCKET` without `support-r2-credentials` breaks every attachment read.** Attachments are written through `env.SUPPORT_BUCKET`, and every **presigned** URL is signed against the `bucket` field inside that secret — a second string the repoint does not touch. Move one without the other and writes land in `<project>-global-support` while signed reads keep addressing the per-environment bucket, so everything stored after the repoint 404s. Nothing in the kit writes it: `pithy support provision` writes no secret, and only `storage` and `media` have provisioners that write theirs. So the report prints the second command beside the first, per environment — and names `pithy secrets create` after them, since nothing in the kit writes this secret and `update` refuses one that is not there. `media` had the same shape and needs no such step — [#519](https://github.com/pithy-sh/pithy/issues/519) converged `MEDIA_BUCKET` *onto* the name `media-r2-credentials` already carried.
  
  **The divergent half has its own remedy now, because it is a different job.** Two stanzas that carry the right name and two different `database_id`s have nothing stale by name, so "export each old database, then execute it against `<project>-global-email-suppressions`" named one string as both source and destination — a database exporting into itself, and `wrangler d1 export` addresses a database by name or binding and never by id anyway. What is true there is that two resources are open, one survives, and `pithy provision` picks it by resolving the *name* on your account rather than by reading the ids — so the decision is yours, the ids in the report are what it is made from, and the losing resource's rows move first. The run lines are enumerated per environment from `ids[].at[].env`, which the entry carried all along while the remedy printed a `<env>` placeholder nobody could paste. And the copy is addressed differently: two databases answering to one name is exactly the state that name cannot resolve, so the branch sends you to a subsection that reaches each one through `-e <env>` and its binding, which is the only form that does.
  
  `pithy doctor` grew the section that finds this: `shared:` names every stanza pointing at something other than the project's one resource, the correct name, the carry-over above, and the command that repoints it — and the second shape of the same fault, two stanzas that name the right database and carry two different `database_id`s. It is the only thing that will ever tell an already-scaffolded project it is split, because every other reader keys on the binding name alone, deliberately, so that a binding you repointed at your own database is never reported as a missing one. It is keyed on the capability's own namer rather than on the manifest field, so a newer CLI beside an older `@pithy-sh/email` still answers — **and under exactly that skew it says the run is not the whole remedy**, because `provision` composes the name from the older manifest and would write the per-environment one straight back. There it names the package to upgrade first. A command that cannot clear its finding on its own is never printed on its own: the step that makes it work is printed above it, every time. The list of which bindings are project-global is the CLI's own rather than the manifests', for that same reason, and `cli/src/ci/globalBindings.test.ts` holds it to every manifest that ships — so a third capability declaring `scope: "global"` cannot be invisible to the one check built to find a split.
  
  `pithy provision` also names any installed `pithy.manifest.json` it could not read — the `faults` half of the scan it had been discarding ([#184](https://github.com/pithy-sh/pithy/issues/184)). The bindings still come from the composed capability, so the resources are still created; what a broken manifest costs is the `scope` and the `resource` that decide what they are **called**, so a project-global database gets created per environment and the run reports success. It is in the plan printed before the confirmation, in the summary, and in `--json` as `manifestFaults`.
  
  `MEDIA_BUCKET` and `STORAGE_BUCKET` had the same split without the `global` half — `<project>-<env>-media-bucket` against `<project>-<env>-media`. [#519](https://github.com/pithy-sh/pithy/issues/519) closes both in this release, and the gate has no exemption rows left.

- [#531](https://github.com/pithy-sh/pithy/pull/531) [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy provision` honors a declined binding, and says what it left out.
  
  `declinedBindings` was read by the reader and ignored by the writer: `pithy doctor` reported the declaration correctly while `provision` created the resource and wrote the binding back into the file the adopter had removed it from. [#440](https://github.com/pithy-sh/pithy/issues/440) fixed this for `pithy upgrade` and provision never got the same treatment.
  
  The cause was not the filter — that shipped. Its input was empty. `provision` resolved manifests from `<root>/node_modules/@pithy-sh/*` while the plan had already moved to the Worker's own, so a capability declared where it is composed had no manifest, its decline resolved as `unrecognized` rather than `honored`, and nothing filtered it. One build, two answers, because two commands asked the question differently.
  
  It now reports every decline rather than only the ones it acted on. A binding nothing composes, one a capability requires outright, one whose kind cannot be declined, and a `declinedBindings` block that will not parse each get a line — the last one mattering most, because an unreadable block silently provisioned everything. `Not created by this run` is stated exactly: a decline never deletes a resource an earlier run created.

- [#531](https://github.com/pithy-sh/pithy/pull/531) [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy provision` says what it will do, then says what it is doing.
  
  It reached an account, resolved every Worker, minted secrets and created databases without printing a character until all of it had settled. A run against a slow account and a hung command looked the same, which is how an operator comes to interrupt work that was fine.
  
  `docs/CLI.md` §3.1 already specified this — an operation in progress prefixes with `▸` and a trailing `...`, and §3.2 ends with `Done.` — and `provision` implemented none of it. The lines were not missing either: the summary already composed `<name>: created.` per resource and simply held every one of them until the end.
  
  So a plan comes first, printed where the confirmation lives — `assertProvisionConfirmed` is the moment an operator is asked to authorize real Cloudflare resources, and it asked without naming one. Then a `▸` line as each resource is reached, and the settled line in place beside it rather than in a block at the end. The plan is the run's own input: the resource set, the Worker set and the store entries come from the same resolution the work loop takes, so a plan cannot drift from what follows it.
  
  Most of the silence was *before* the loop, which is why streaming it alone was not the fix. And the pairing is what makes an interrupted run readable — provisioning is idempotent, but idempotence only helps someone who knows where it stopped, and the last `▸` names the resource that was in flight.
  
  Plain lines, printed once, never redrawn: a repainting spinner would collapse the history this exists to leave behind and write cursor escapes into every CI log. `--json` is untouched — still exactly one line, byte for byte, pinned by a test.
  
  `pithy secrets provision` needs the same treatment and does not have it yet.

- [#531](https://github.com/pithy-sh/pithy/pull/531) [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy secrets create` asks a `json` secret one field at a time, instead of one blind blob.
  
  It prompted once, masked, for a whole JSON document — brackets and all, unseen, with no feedback until the last character and then `Secret 'payments-provider-credentials' is not valid JSON.` It landed hardest on the credentials nothing can mint: a payment rail's keys, an OAuth client secret, taken by a human from somebody else's console and entered once.
  
  On a terminal the registry entry's schema is now walked and each field asked for on its own, using that field's own `.describe()` as the question. Every field is masked, with no exceptions — these values arrive by paste, so masking costs an operator nothing they were going to use. What the answers assemble into goes through `validateSecretValue` like any other value: one parse gate, unmoved.
  
  Which blocks of a bundle get asked for is the capability's answer, not the CLI's guess. `PaymentsProviderCredentials` is five optional rail blocks and only `pithy.config.ts` knows which two are on, so `payments()` states it on the new `Capability.secretBranches` seam and the CLI reads it. One configured rail is named and asked for; several become a checkbox of exactly those; a rail that is off is never offered and never written. The keys happen to match the toggles one-for-one today, and matching them by name would have been right by luck.
  
  Piped input is untouched: one whole JSON document, byte for byte, because that is what CI and agents send. A schema the walk cannot render falls back to the single prompt — refusing to ask is fine, guessing a shape is not.
  
  Three things a per-field prompt has to get right, and it now does. **A field is asked for on its own line only once somebody has said it fits on one.** A masked prompt truncates a longer paste to a single line — the first if your terminal sends carriage returns, the last if it sends newlines, both measured against the real prompt under a real pty — and the surviving fragment satisfies `z.string().min(1)`, so the corrupt bundle passes validation and surfaces as a signature that never verifies. So every string field of every `json` secret now declares itself, `.meta({ multiline: true })` or `.meta({ multiline: false })`, and a repo-wide test fails any field in the kit that has not. Apple's and Google's private keys say they span lines; a secret with one among the blocks you configured is asked for as a single JSON document instead. **A field that has said nothing is treated exactly the same way** — in your own registry that is what keeps a value nobody classified out of a single-line prompt. A field marked single-line and handed a PEM anyway is refused at the prompt, by name. **An update says what it replaces every time**, not only when a checkbox renders: the value is sealed under a master key the CLI cannot read, so a block for a rail you switched off is dropped by the write — and the project down to one rail, which gets no checkbox, was the case that most needed telling. **And a failed field is named where an operator can read it** — on the problem line, not in `detail`, which reaches no surface at all.
  
  **`pithy secrets` asks two questions about your terminal, and keeps them apart.** *Is a document being piped to me* is stdin's answer and nobody else's — a pipe, a heredoc, a file, with `--json` or without, into a terminal or into a file, all read the same document the same way. *May a prompt be drawn* is stdout's and `--json`'s. One boolean for both is how a multiselect ended up behind a check on stdin alone, and how the first fix for that turned `--json` on a terminal, and any run with output redirected to a file, into a silent unmasked read of the operator's terminal for a credential. Both questions are now named separately, and the case with neither a document nor a way to ask refuses and says how to pipe one, rather than reading the terminal or waiting forever.
  
  `pithy doctor` also names a command that runs, once. A `cf-secrets-store` secret nothing can mint gets a `pithy secrets create` line, and for a **`global`** one that line no longer carries `--env` — a value identical in every environment cannot be narrowed to one, so `pithy secrets create <name> --env prod` was refused by the rule and the adopter got a second complaint instead of a value. That line is now printed **once for the Worker** rather than once per environment: it named every stanza short of the secret in three identical sentences, and an adopter following them in order could run exactly one before `Secret 'X' already exists.` And `pithy secrets provision` is named only for what it actually creates — the values the kit composes and the master key. A `bootstrap` secret of your own is read from its binding and composed by no step, so it gets the `create` line rather than a command that would create nothing for it ([#517](https://github.com/pithy-sh/pithy/issues/517)).

- [#531](https://github.com/pithy-sh/pithy/pull/531) [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy provision` reports a missing secret at the address the Worker actually binds.
  
  `secretsStoreBindings` composed each entry's name from the registry entry's own `scope`, then returned only the binding for the ones it could not find. So the report recomposed the name, and the only scope a caller holding a bare binding can supply is a guess: `"environment"`, for every missing secret. For a `global` one that is the wrong address — an operator reading `--json` and creating the value there creates it, is told nothing is wrong, and still deploys a Worker with an unbound secret.
  
  The producer knows the scope, so the answer travels instead of being derived twice: a missing secret is `{ binding, entry }`. Both scopes are asserted in one test, because a producer that hardcoded either satisfies a test that checks only the other.

- [#531](https://github.com/pithy-sh/pithy/pull/531) [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5) Thanks [@kingmesal](https://github.com/kingmesal)! - A secret write knows where the value goes, and `pithy secrets rm` performs the revocation it reports.
  
  `SecretWriteRequest` carried no `backend`. Every write therefore reached the environment's manager Workflow, which writes one place: the encrypted D1. So `pithy secrets create STRIPE_SECRET_KEY --env prod` exited 0, printed a success line, and left an encrypted row no reader ever opens — the Secrets Store entry the Worker actually binds stayed absent. `pithy secrets rm CFS_ENV_MINT --env staging` printed `CFS_ENV_MINT removed from staging.` and deleted that same shadow row while the live entry stayed present and stayed bound in `wrangler.jsonc`. An operator revoking a leaked credential was told it was gone while the Worker kept reading it.
  
  A request states its backend now, and one router turns that into a writer. A `d1` secret goes to the manager Workflow, unchanged. A `cf-secrets-store` secret is written straight into the account's Secrets Store, at the `<project>-<env>-<secret>` entry composed by the same code `pithy secrets provision` looks it up with — so what you write is what gets bound. `create` refuses a name already there and `update` refuses one that is not, in both stores alike, and `rm` deletes the entry the Worker reads. The manager's dispatcher refuses anything but `d1` rather than accepting it: a write path added later that forgets to route fails at the first dispatch instead of quietly filling a database with values nothing looks in.
  
  **That closes the four cells that had no command at all** — a `cf-secrets-store` secret, environment- or global-scoped, whose value is one only a human holds: an OAuth client secret, a payment rail's key, a shared HMAC key, an adopter's own `bootstrap` value. Every Secrets Store write site in the kit composed its own value and none accepted one you were holding, which is why four rounds of naming a different command each failed. `pithy secrets create` is the command, and `pithy doctor` names it again.
  
  **`rm` also says what it cannot do.** The entry is gone; the Worker's `wrangler.jsonc` still carries the `secrets_store_secrets` line naming it, and nothing in the kit removes one, so the next deploy of that Worker fails until the binding goes or the value comes back. That prints under the removal rather than being left to be found.
  
  **`SECRETS_ENCRYPTION_KEYS` is refused in all three modes.** It is the master key every other secret in an environment is sealed under: `create` and `update` orphan all of them, `rm` loses them. Before the write path knew its backend the damage was quieter and no smaller — a master-key-shaped value was written as a versioned envelope into the very database the master key opens. `pithy secrets provision` creates it when it is absent, and that is the only thing that writes it.
  
  **`pithy provision` and `pithy doctor` give one answer about a missing entry, not merely one renderer.** They had a renderer each, and a reviewer running both to completion on one project found doctor's corrected and provisioning's still naming the dead end. Sharing the renderer was the first fix and was not enough: there are two answers — `pithy secrets provision` for an entry the kit composes a value for, `pithy secrets create` for one only you hold — and provisioning went on asking for the second every time. So it told an operator to hand-write `SECRETS_ENCRYPTION_KEYS`, which `pithy secrets create` refuses outright, and that is the entry a bare `pithy provision` most reliably reports unbound. One function decides now, over the registry facts both reports read, and both are driven over every cell and compared. The `--env` flag is on the command only where the write rule accepts one, which is what the third attempt at this line got wrong. The Dev secrets block asks `isProvisionableSecret` rather than reading the `bootstrap` axis, so both halves of that report answer *what creates this value* the same way. And `devSecrets.bootstrapUnmintable` is pinned: `doctor.md` documented it for adopters while nothing held the payload to it.
  
  **A `bootstrap` secret's entry holds the value, not an envelope around it.** The store writer wrapped every value in the `{ currentVersion, versions }` envelope the ordinary reader decodes. That is wrong at the root for a `bootstrap` secret, which is *defined* as one read before the store that decoder needs is open: `resolveEncryptionConfig` takes the binding's plaintext, parses it, and has no decode step an envelope could survive. So `pithy secrets create` on such an entry reported success over a value the Worker answers `is not a valid EncryptionConfig` to, at its first request. `[#323](https://github.com/pithy-sh/pithy/issues/323)` settled the identical question for the dev secrets file and stated the rule generally — the destination receives the payload, not a wrapper — and one function makes that decision for both destinations now. The test is the far end rather than the shape: a real write, then the real boot reader parsing what it stored.
  
  **`pithy secrets rotate` writes where the registry says the secret is held.** It was the one value-touching command left off the router, because a rotation also needs the ledger and the ledger is the manager's alone. A `cf-secrets-store` rotation therefore ended in a 500 raised at the store write — and with a `provider` rotator that write is *after* the issuer has rolled the credential, so the kit asked a provider for a new secret, received it, and threw before storing it. Rotation is routed now, and everything refusable is refused before the issuer is called: an unreachable Secrets Store and an `update` of an entry that is not there are both facts about the destination, both knowable in advance, and both were being discovered at the write.
  
  **And a `d1` rotation asks the same questions, which it did not.** The pre-flight landed on the Secrets Store writer alone; the manager's dispatcher implemented none, the router asked for one with `?.`, and an absent method resolved. So on the more common backend the ordering was exactly what the pre-flight had been added to prevent: the rotator ran, the issuer rolled the credential, and the dispatched `update` came back `Secret 'X' does not exist` — the old credential dead at the issuer, the new one existing only in the process raising that error. The manager is asked now, through the one mode of its write Workflow that writes nothing, so *is this manager there* and *is this secret there* are both answered while the previous credential is still live and the command can simply be run again.
  
  **A backend that skips the pre-flight is a compile error.** That is the actual repair, because one writer having the guard and the other not is how this survived a fix aimed at it. Every route on the router is a `PreflightSecretDispatcher`, and so is what `pithy secrets rotate` accepts — a backend with nothing to refuse in advance says so through `withoutPreflight`, in words, with a reason. The ordering is a property of the dispatcher rather than of whichever writer happened to be written carefully.
  
  The rotation tests assert the **order of the calls**, on both backends, through the real `rotateSecretValue` and the real writers: the rotator is called zero times when the destination refuses, no ledger row is opened, and the credential the issuer holds is untouched. An exit code proves nothing here — the command exited non-zero throughout, *because* the credential was gone.
  
  **A `global` Secrets Store write says what it changed.** It reported the environment it was dispatched through — the canonical one, an implementation detail — when what changed is the single account-level entry every environment's stanza binds. `payments-provider-credentials written to prod` understated it by every environment but one, and an operator who then went to update staging separately was acting on a report of work already done.
  
  Every test on this surface now asserts **where the value landed** — a recording Secrets Store and a recording database, table-driven over every backend, scope and origin a registry can hold — rather than that the command exited 0. Every previous test here passed on the exit code, which is exactly why all of this survived four rounds.

- [#531](https://github.com/pithy-sh/pithy/pull/531) [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5) Thanks [@kingmesal](https://github.com/kingmesal)! - One namer for one bucket: `MEDIA_BUCKET` and `STORAGE_BUCKET` are composed once.
  
  [#513](https://github.com/pithy-sh/pithy/issues/513) gave `BindingSpec` a `resource` field — the `<thing>` segment where it is not the kebabbed binding name — and pointed every writer at it, and left these two out because they are the `resource` half without the `scope` half. So `pithy add` and `pithy provision` went on composing `<project>-<env>-media-bucket` from the binding name while `mediaBucketName` composed `<project>-<env>-media`. Two names for one bucket, which is exactly the property [#513](https://github.com/pithy-sh/pithy/issues/513) exists to remove. `storage` had it identically.
  
  **Both buckets were real, and the objects are in the one the capability names.** `pithy provision --env <env>` created `<project>-<env>-media-bucket` and wrote it into the stanza, so `env.MEDIA_BUCKET` opened it; `pithy media provision` created `<project>-<env>-media` and wrote its name into `media-r2-credentials`, which is the bucket every **presigned** URL addresses. Uploads never pass through the Worker, so they landed in the capability's bucket while a server-side read through the binding in the **app** Worker looked in the other one and found nothing — and `pithy media deprovision --storage` deleted the one holding the objects. The enrichment Worker is the exception that shows the shape: `resolveMediaConfig` binds its `MEDIA_BUCKET` to `<project>-<env>-media` directly, so `workflows/worker.ts`'s `env.MEDIA_BUCKET.get` was reading the right bucket all along. Converging the two points every binding at the bucket the uploads were already going to.
  
  The manifests state it now — `"resource": "media"` and `"resource": "storage"` — so `pithy add` proposes that name and `pithy provision` creates and binds it. Each capability's namer already composed the same string and still does, through its own `resourceNames(project).env(env).r2(…)` call; the manifest line and the namer are two statements of one fact, held to each other by `ci/bindingResourceNames.test.ts`, which compares every provisionable binding in every shipped manifest against the function that names it at a four-character project name and at the longest one a config may declare. That gate carried an exemption row for each of these. Both are deleted, and it now has none.
  
  **The binding keeps `_BUCKET` and the resource drops `-bucket`, deliberately.** A binding is read in a Worker as `env.MEDIA_BUCKET`, and the suffix is what says which kind of thing it is at the point of use. A resource name already carries its kind, because `r2` is the namespace it was composed for — so the suffix repeats it, and `docs/NAMING.md` has advertised the short form to adopters all along. Renaming the *binding* instead was considered and rejected under [#513](https://github.com/pithy-sh/pithy/issues/513): `SUPPORT_BUCKET` appears as a key in an adopter's `declinedBindings`, which a rename would silently un-decline.
  
  **Rollout, for a project that already has both buckets.** Not a hazard, but worth doing in order. `@pithy-sh/storage`'s sweep Workflow deletes on a cron, and it is already guarded twice over: candidates are filtered by `isDerivedObjectKey`, a prefix test on keys the capability minted itself — its docstring says the sweep uses it "to leave a co-tenant's objects alone" — and anything carrying a `pithy_storage_objects` row in a quota-counted status is skipped as claimed. So an adopter's own objects and any other capability's are untouched by construction. The narrow case the rename opens is storage's *own* derived objects sitting in the abandoned bucket, whose rows were written under the other name: those read as unclaimed. `StorageSweepParams.dryRun` exists for exactly this — run one dry sweep after the rename and before the first live one, and check what it would have deleted. There are no adopters on this path today, so the exposure is theoretical; recorded so the order is deliberate rather than lucky.
  
  **Media has a second one, and it is the sharper half: objects the rename turns into permanent orphans.** Media's delete goes through `env.MEDIA_BUCKET`, which before this change opened `<project>-<env>-media-bucket` — the empty bucket. So an **R2-backed** media delete removed the `pithy_media_assets` row and was a no-op against the object, which was sitting in `<project>-<env>-media` all along, put there by a presigned upload. Only that branch: `media/src/storage/storage.ts` returns early for `cf-images` and `cf-stream`, which delete through their own APIs and always worked. Converging the binding fixes deletes from here on and does nothing for those: the row that named them is gone, so nothing in `media` will ever reach them again, and unlike `storage` there is no sweep to find them. They are billable bytes nobody can enumerate through the kit.
  
  Any project that deleted an R2-backed media record before this release should list `<project>-<env>-media` over R2's S3 endpoint and reconcile it against `pithy_media_assets` before the rename, while the row set is still the one those objects were written under — a key with no row is a deleted record's object, and deleting it is safe. After the rename the same reconciliation still works; it just no longer has a moment where the two halves were written by the same version. `pithy media deprovision --storage` deleted the bucket holding the objects, which is the other half of this and is fixed by the same convergence.
- Updated dependencies [[`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5)]:
  - @pithy-sh/email@0.1.7
  - @pithy-sh/core@0.3.0
  - @pithy-sh/secrets@0.1.6
  - @pithy-sh/cloudflare@0.1.6
  - @pithy-sh/turnstile@0.1.6

## 0.2.1

### Patch Changes

- [#508](https://github.com/pithy-sh/pithy/pull/508) [`a6b4961`](https://github.com/pithy-sh/pithy/commit/a6b4961bcaa890437ff0707df064823485633d38) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy doctor` and `pithy upgrade` see the capabilities a Worker composes, not the ones the root happens to install.
  
  Discovery scanned `<root>/node_modules/@pithy-sh/*`. That held for as long as every project had the root copy, and every project did, because `pithy add` writes each capability to both manifests — so the root declaration was load-bearing and nothing said so. It fails in exactly the shape the kit tells adopters to adopt: capabilities are per-Worker, and a project that declares one only where it is composed installs it under `apps/<name>/node_modules`, where the root scan never looks.
  
  **A manifest that does not resolve is not an error, it is a skip.** Every loop in the plan is keyed on the manifests, so bindings went unchecked, config options unread and generated values uncompared — and `prerequisites` answered `ok` for a composition genuinely missing a required peer. Measured against 0.2.0 on one project with one broken config: the fault is reported when `@pithy-sh/auth` sits in the root `node_modules` and the project reads as healthy when it does not. Not narrowed advice but a wrong answer, on the check an adopter reads before deploying, indistinguishable from health.
  
  The plan now resolves manifests from the Worker and the root together, the Worker's copy winning because it is the one that Worker loads. `pithy upgrade`'s two write paths take the same route, so an upgrade no longer skips the bindings of a capability declared where it is used. `Project capabilities:` counts every Worker too, instead of reporting "all up to date" about packages it never saw.
  
  The composed set stays the authority on what belongs to a report, so a package left behind in `node_modules` after its declaration was removed still contributes nothing.

## 0.2.0

### Minor Changes

- [#505](https://github.com/pithy-sh/pithy/pull/505) [`ac4db92`](https://github.com/pithy-sh/pithy/commit/ac4db92f6549c57c88b68d68eccaa552480ec437) Thanks [@kingmesal](https://github.com/kingmesal)! - **Organization billing without first declaring user billing.** `payments`' `billingSubject` is required, offers two values, and refused one of them — so the only route to a B2B project's own billing model was `pithy add payments --set billingSubject=user`, a value that is wrong for the project, followed by a hand-edit. The end state was right and both refusals that produced it were right. The path was the bug: an adopter's git history recorded a command naming the mode they did not want, and a regeneration audit had to explain why.
  
  `pithy add payments --set billingSubject=organization` is now taken. It writes the choice, scaffolds `apps/<worker>/src/billing/subject.ts` exporting a `resolveSubject`, imports it, and passes it to `payments(...)`. One line of output says the rest: that file is scaffolded, not written, and this Worker refuses to boot until it answers which organization a caller is acting for.
  
  **The scaffold is a marked absence, never a working stub.** A resolver returning nothing would compose cleanly and then deny every entitlement gate — indistinguishable from a customer who has not paid, with a support ticket from a paying company as the first symptom. So the scaffolded resolver answers nothing and is branded unimplemented, and `@pithy-sh/payments` refuses the Worker's entrypoint while the brand is on it. Composition still accepts it, which is what keeps `pithy migrate`, `deploy`, `doctor` and `upgrade` working in the project the scaffold just landed in — every one of them evaluates that config to learn what the Worker composes. Composing `organization` with **no** resolver at all is refused at composition exactly as before.
  
  `Capability` gains an optional `boot` hook for that distinction. `createBackend` is assembled by tooling as well as by Workers; `createEntrypoint` is only ever called by a Worker's own entry, so `boot` is where a capability refuses a composition that must load and must never serve.
  
  **Re-running writes nothing.** The registration is already there, the import is already bound, and a file at the seam's path is the adopter's whatever it contains — three independent guards, because losing a resolver somebody wrote is worse than the bug this fixes.
  
  A manifest declares this with `choicesNeedingSeam`, naming a seam from `CONFIG_SEAMS` — a closed set in `@pithy-sh/core`, so the identifier, the path and the import specifier that reach the adopter's TypeScript are the kit's and never a package's free text. `choicesNeedingCode` stays for a choice the kit cannot scaffold; a choice states one or the other, never both.

### Patch Changes

- [#506](https://github.com/pithy-sh/pithy/pull/506) [`e3d03cb`](https://github.com/pithy-sh/pithy/commit/e3d03cb1f39c47e5e26382b8a97dffbef4814e85) Thanks [@kingmesal](https://github.com/kingmesal)! - Two things a new project met on its first run, and one gate each.
  
  **A scaffolded `biome.jsonc` no longer reports a schema mismatch.** The starter declared `@biomejs/biome` at `^2.5.8` beside a `$schema` naming `2.5.8`. The caret floats and a URL cannot, so the first `biome check` an adopter ever ran resolved a newer patch against an older schema and said so. Nothing failed — it is `info` severity — which is the reason to fix it rather than the reason not to: the first diagnostic a project shows its owner should not be one they are taught to skip. Biome is now pinned exactly, in the starter and in this repository, which is what a linter wants anyway.
  
  **`docs/commands/payments.md` named a command that does not exist.** It said `pithy secrets set payments-provider-credentials`, twice, and the spelling is `create`. That line is the documented path for every externally issued credential in the product — Apple's `.p8`, Google's service-account key, Stripe's pair, Lemon Squeezy's and Paddle's keys — so a reader following it exactly failed on the one step nothing can do for them.
  
  Both are now checked. A Biome config's `$schema` must name the version the manifest beside it pins, and every `pithy <command> <subcommand>` written in a code span anywhere in `docs/` must be a command the CLI actually has.

- [#506](https://github.com/pithy-sh/pithy/pull/506) [`e3d03cb`](https://github.com/pithy-sh/pithy/commit/e3d03cb1f39c47e5e26382b8a97dffbef4814e85) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy doctor` reports a generated binding value the kit has since changed its mind about.
  
  A rate limiter's `namespace_id` is derived from its binding name, so two limiters can never share one budget. The docstring said that stability was also "the same across `pithy upgrade` retrofitting an older project", and that retrofit does not exist: the entry is written once at `pithy add` and never revisited, so a project scaffolded before the derivation keeps the id the old positional counter gave it — `1001` where the kit now writes `3093`. The claim is corrected, and the divergence is no longer invisible.
  
  Nothing rewrites the value. A `namespace_id` is a live budget's identity, so changing it re-partitions traffic that is already flowing, and a value an adopter tuned is indistinguishable from one that merely predates a change. So doctor states both numbers, names the environments carrying it, and leaves the decision alone — it never fails the exit, and offers no command, because there is none.
  
  `pinnedBindings: { AUTH_RATE_LIMITER: "reason" }` on a Worker's `pithy.config.ts` settles the line, the way `declinedBindings` settles a deliberate absence. The reason is required for the same reason it is there: a pinned value still prints, with the adopter's sentence where the instruction was, so the next person reads a decision rather than a difference. A pin whose value already matches, or which names nothing this Worker composes, is reported as stale and stays green.
  
  The comparison is scoped to values the kit owns. A limiter's `limit` and `period` are the adopter's to tune, a D1 `database_name` is a proposal, and a `workflows` entry already has its own line — none of them is reported here.

- [#504](https://github.com/pithy-sh/pithy/pull/504) [`fb8e246`](https://github.com/pithy-sh/pithy/commit/fb8e246d9cd1a74b05a1ee4fb080b5068be00b42) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy secrets` sees every capability's secrets, not just the secrets capability's own.
  
  A capability declares the secrets it reads: `auth` its session secret and both OAuth credential pairs, `email` its link signing key, `payments` its provider credentials. `resolveSecretRegistry` read `secrets({ registry })`'s own slice and nothing else, so from the CLI those secrets did not exist. `pithy add auth` ends by naming `pithy secrets create auth-session-secret`, and that command answered `Secret 'auth-session-secret' is not declared in the registry.`
  
  It survived because nothing surfaced until a deployed environment was needed. The capabilities mint their own dev values, and `doctor` already reads the union — so local work was fine and the first deploy was not, with no path at all for five secrets including every externally issued credential in the product.
  
  It now aggregates the same slices the Worker does, through the same function the `secrets` capability's `compose` hook calls, so one merge rule governs both and a contradictory redeclaration of one name is refused in one place. Composing would not have been enough: the hook keeps its combined registry in a closure and never writes it back.

- [#502](https://github.com/pithy-sh/pithy/pull/502) [`b9ed2ff`](https://github.com/pithy-sh/pithy/commit/b9ed2ffa95338b49ce1aabe8efb94a870844a05e) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy alias` leads with the advice that works.
  
  The command said `Reload your shell or run: source ~/.bashrc`, and sourcing is the half that can silently do nothing. An init above the block — atuin, fnm, mise, conda — commonly ends with a top-level `return` once it has already run, and inside `eval` that returns from the rc file itself, so every line below it is skipped. The alias is written correctly, the command exits 0, and the shell that asked for it never gets it. We append at the end of the file, which puts our block below every such init.
  
  Opening a new terminal has none of that: the guard does not fire on a first load. So it goes first, and `source` stays as the faster option for anyone whose rc file runs to the end.
- Updated dependencies [[`ac4db92`](https://github.com/pithy-sh/pithy/commit/ac4db92f6549c57c88b68d68eccaa552480ec437)]:
  - @pithy-sh/core@0.2.0
  - @pithy-sh/cloudflare@0.1.5
  - @pithy-sh/email@0.1.5
  - @pithy-sh/secrets@0.1.5
  - @pithy-sh/turnstile@0.1.5

## 0.1.5

### Patch Changes

- [#494](https://github.com/pithy-sh/pithy/pull/494) [`b887113`](https://github.com/pithy-sh/pithy/commit/b887113ab50ba3f1cf80e68f9148319d0839b172) Thanks [@kingmesal](https://github.com/kingmesal)! - A command no longer loads a network client to print its own flag list.
  
  `pithy add --help` took 786 ms. A `--cpu-prof` said that roughly 53% of it was Node's own module loader — resolving and parsing files the command never intended to use. Zod was 2.3% of the profile and citty imported in 6 ms, so it was neither the schemas nor the command tree. It was two leaves: `miniflare` (~290 ms), reached through `migrations/run.ts`, and the Cloudflare SDK (~300 ms), reached through anything naming `CloudflareClients` as a value.
  
  Both now load at the point of use. `const { Miniflare } = await import("miniflare")` inside the three functions that start one, and every REST client the CLI builds goes through one `cloudflareClients()` helper that imports the module when a command has decided to talk to Cloudflare.
  
  Measured as the minimum of twelve warm runs, before and after interleaved on one machine:
  
  | | before | after |
  |---|---:|---:|
  | `pithy add --help` | 786 ms | 255 ms |
  | `pithy doctor --help` | 813 ms | 263 ms |
  | `pithy deploy --help` | 816 ms | 206 ms |
  | `pithy migrate --help` | 771 ms | 326 ms |
  | `pithy --help` (loads all 25) | 1076 ms | 668 ms |
  | `pithy --version` | 43 ms | 43 ms |
  
  `pithy token --help` is the one command still reaching the SDK, because `TOKEN_STORES` is interpolated into the `--store` flag's description and citty evaluates that at import. It is written down in the gate with what it would take to remove.
  
  A gate holds the rest. `ci/lazyHeavyImports.test.ts` derives the static import graph from every command module, follows it across package boundaries, and fails on any reach into a named heavy package that is not recorded — in both directions, so an exception that has been fixed has to be deleted rather than left standing. Nothing about the next such import will look wrong, and its cost is invisible: no test fails and no output changes, the command is simply a third of a second slower for everybody who ran a different one.

- [#497](https://github.com/pithy-sh/pithy/pull/497) [`82bb9a0`](https://github.com/pithy-sh/pithy/commit/82bb9a0ce3a70ac0f66cc86d8b7bae64f9a3109e) Thanks [@kingmesal](https://github.com/kingmesal)! - A config that will not load tells you which of three things went wrong.
  
  An unresolvable import used to get one sentence whatever the cause: *Install the project's dependencies (bun install), or correct that import.* For a missing dependency that is right. For the other two — a package that is installed but does not provide the subpath, and a relative import of your own file — `bun install` is guaranteed to change nothing, so the advice cannot be followed and following it teaches you nothing.
  
  The three now read differently, and two of them say plainly that installing will not help:
  
  ```
  Nothing provides "some-package". Install the project's dependencies (bun install), or correct that import.
  "pkg/src/gone" is not something its package provides. Check the version you have, or correct that import — installing dependencies will not help.
  Nothing at "./src/gone". Create that file or correct the import — installing dependencies will not help.
  ```
  
  **And the message names the file the way you wrote it.** On node the runtime hands back an already-resolved absolute path, so this line printed `/home/…` into guidance you are meant to act on — while every other refusal in the module deliberately drops our own frame.
  
  Where a runtime supplies it, a failure also names the package the import was written in. That is the half that would have pointed at the real culprit in [#480](https://github.com/pithy-sh/pithy/issues/480), where the message named the one dependency that was fine.

- [#495](https://github.com/pithy-sh/pithy/pull/495) [`509d921`](https://github.com/pithy-sh/pithy/commit/509d921580b6630d27a7534f29206e8e8a4d3678) Thanks [@kingmesal](https://github.com/kingmesal)! - Your `pithy.config.ts` can import your own modules again.
  
  0.1.4 could not load a config containing an ordinary TypeScript import of a local file:
  
  ```
  Nothing resolves ".../apps/board/src/secret/registry"
  ```
  
  The file was there. Until [#481](https://github.com/pithy-sh/pithy/issues/481) the CLI ran on Bun, whose resolver reads `./src/secret/registry` as `registry.ts`; it runs on node now, which strips types from the config and then refuses the extensionless specifier inside it. Reported by `pithy-sh/dashboard`, whose config has eleven such imports.
  
  The CLI registers a `node:module` resolve hook before loading a config. It runs only after node's own resolution has failed, and only for relative specifiers — a bare specifier is a package and stays with node and the `exports` map.
  
  **Every distributed file now carries its SPDX notice**, built from the package's own declared license through the same `buildHeader` that stamps source. `@pithy-sh/audit` is `FSL-1.1-MIT`, so this is not decoration: its compiled output would otherwise have claimed MIT while its source said FSL. `bun run verify-published` refuses a tarball missing one.
  
  **`@pithy-sh/cli` now declares `node >=22.18.0`**, which is what it has always needed — unflagged type stripping, without which a `.ts` config cannot be imported at all. The libraries ship compiled JavaScript and still run on 22.0. `pithy` refuses an older node at startup with a message naming both versions, because `engines` only warns unless you set `engine-strict`.

- [`1b3a116`](https://github.com/pithy-sh/pithy/commit/1b3a116e2f21d9c80fa1e494270205f7f8224c2c) Thanks [@kingmesal](https://github.com/kingmesal)! - Every distributed file carries its SPDX notice.
  
  The source stamper has always run on `src`. Nothing stamped what is built from it — tsdown drops a file's leading comment on emit, and `tsc --emitDeclarationOnly` drops one that is not attached to a declaration — so the `.js` and `.d.ts` an adopter actually opens carried no notice while every source file did. The tarballs have always shipped `LICENSE` and declared a license, so nothing was ever unlicensed; what was missing is the notice on the artifact.
  
  Both halves are stamped now, from **the package's own declared license**, through the same `buildHeader` that writes source. `@pithy-sh/audit` is `FSL-1.1-MIT`, so this is not a formality: a notice fixed at MIT would have put the wrong terms on its compiled output while its source read correctly.
  
  `bun run verify-published` refuses a tarball shipping a `dist` file without one.
  
  No code changed in this release for most of these packages — the bytes differ only by the two comment lines at the top of each built file.
- Updated dependencies [[`82bb9a0`](https://github.com/pithy-sh/pithy/commit/82bb9a0ce3a70ac0f66cc86d8b7bae64f9a3109e), [`509d921`](https://github.com/pithy-sh/pithy/commit/509d921580b6630d27a7534f29206e8e8a4d3678), [`1b3a116`](https://github.com/pithy-sh/pithy/commit/1b3a116e2f21d9c80fa1e494270205f7f8224c2c)]:
  - @pithy-sh/core@0.1.5
  - @pithy-sh/cloudflare@0.1.4
  - @pithy-sh/email@0.1.4
  - @pithy-sh/secrets@0.1.4
  - @pithy-sh/turnstile@0.1.4
  - @pithy-sh/ui-react@0.1.4

## 0.1.4

### Patch Changes

- [#492](https://github.com/pithy-sh/pithy/pull/492) [`8941abb`](https://github.com/pithy-sh/pithy/commit/8941abbb8a0e1cfe4827a4cf2a820f34e88b306b) Thanks [@kingmesal](https://github.com/kingmesal)! - A scaffolded Worker declares the runtimes its capabilities require, so the project can load them.
  
  0.1.3 made `zod`, `kysely` and `hono` peer dependencies of every capability — one copy is one type — and shipped without the other half. A peer is a requirement the *consumer* satisfies: npm installs one at the top, and **bun, for a workspace member, does not**. So a project scaffolded by `pithy init` declared its capabilities, nothing declared their peers, and `@pithy-sh/core` could not load inside it at all:
  
  ```
  $ node -e 'import("@pithy-sh/core/src/error/pithyError")'   # from apps/board
  ERR_MODULE_NOT_FOUND: Cannot find package '@pithy-sh/core'
  ```
  
  `hono` was the one of the three that never broke, because the Worker template had always declared it. `zod` and `kysely` are declared beside it now, by both producers of a Worker manifest.
  
  **`pithy add` carries a capability's required peers with it**, read from the installed package rather than from a list, so a capability that needs something new is handled without a release. Two kinds are skipped: an optional peer — `payments` and `i18n` declare `react`, used only by their `client/` and `react/` modules, and a server composition never loads one — and a kit sibling, which is a prerequisite the CLI already refuses on and names.
  
  `react` is marked `optional` on those two, which is what it always was.
  
  If you are on 0.1.3 and your Worker builds, you already declare these and nothing changes. If it does not, upgrading fixes it — or add `zod` and `kysely` to `apps/<worker>/package.json` by hand.
- Updated dependencies []:
  - @pithy-sh/core@0.1.4

## 0.1.3

### Patch Changes

- [#481](https://github.com/pithy-sh/pithy/pull/481) [`24de77d`](https://github.com/pithy-sh/pithy/commit/24de77d3c66ba179556a718446deb421920b8d3d) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy` runs on Node. The binary was raw TypeScript behind a `bun` shebang, so it installed for everyone and started for nobody without Bun.
  
  ```
  $ PATH=without-bun pithy --version
  /usr/bin/env: 'bun': No such file or directory
  ```
  
  `bin` is `./dist/bin.js` now, behind `#!/usr/bin/env node`. Bun was never a runtime this code needed — nothing under `src` uses a `Bun.*` API or imports from `bun:` — it was loading TypeScript, and every package having a build ended that job. One shebang serves everyone, because Bun runs plain JavaScript; a `bun`-else-`node` dispatcher would need the same build for its fallback and adds a branch that can be wrong.
  
  **Wrangler runs through your project's package manager, not through Bun.** Every command that reaches Cloudflare shelled out to `bun x wrangler`, and reported `Is wrangler installed and on PATH?` when wrangler was installed and Bun was what was missing. It reads your lockfile now — `bun x`, `pnpm exec`, `yarn`, or `npx` — and if the runner itself is absent, it names the runner.
  
  **Packages build unbundled, so a module keeps its own path.** Left to bundle, rolldown hoists shared code into chunks at the output root, which moves any path a module computes from `import.meta.url`: `pithy init` looked for its vendored starter one directory above the package and reported `This pithy install is missing its starter template` on an install that had it. `dist/` mirrors `src/` exactly now, which is what three separate rules were already assuming.
  
  The clean room runs `pithy` with Bun removed from PATH, and `bun run verify-published` refuses a `bin` that is TypeScript or that the tarball does not carry.

- [`9579441`](https://github.com/pithy-sh/pithy/commit/9579441c0cd49bb690f21451a8ec07460e1220d9) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy ui add` no longer crashes on the manifest `pithy init` wrote.
  
  It crashed for any adopter whose resolver landed below zod 4.4.0, and for nobody else — the second command of the standard first run, on a file the first command had just written. Below that version `z.record`'s key check enumerates symbol keys, and comment-json hangs a document's comments off exactly those, so a manifest was refused for having comments in it. Bisected: 4.0.0 through 4.3.6 fail, 4.4.0 onward pass.
  
  **The defect was the range, not the code.** Every package declared `zod: ^4.0.0` while depending on behavior that arrives in 4.4.0 — a promise about every version in the range that only some of them keep. The floor is now `^4.4.0`, and `manifests.test.ts` holds it there with the reason attached.
  
  Nothing loosens `z.record`'s key check. Symbols are preserved deliberately so an adopter's comments round-trip ([#222](https://github.com/pithy-sh/pithy/issues/222)), and the schema already validates by delegation to keep that true.
  
  The reporter is fixed too, separately. `whereItBroke` joined an issue path with `Array.prototype.join`, which throws on a symbol — so it threw while reporting, and the adopter got a `TypeError` from an unrelated file instead of a word about theirs. It stringifies each segment now. Nothing in the kit produces such a path any more; a function whose job is to name where something broke still must not be able to break.

- [#479](https://github.com/pithy-sh/pithy/pull/479) [`24d3245`](https://github.com/pithy-sh/pithy/commit/24d32459145ccedd8b2c3b6cf715646acdfdabaa) Thanks [@kingmesal](https://github.com/kingmesal)! - Every package now ships JavaScript with declarations beside it, so node can import the kit.
  
  `exports` pointed at `./src/*.ts`. That works for every consumer with a bundler — wrangler, Vite, vitest transforming a test — and fails for the one with none: node, which refuses to strip types under `node_modules` and cannot be argued out of it. An adopter's `vitest.config.ts` importing `@pithy-sh/vite` died there with `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`, and so would any Node script that touched the kit.
  
  Each package builds with tsdown for the JavaScript and `tsc --emitDeclarationOnly` for the types. Two tools because each does one half well: tsdown resolves relative imports to real extensions and leaves siblings external, so `core` is not copied into the twenty packages that depend on it, while its own declaration bundling would flatten `src/error/pithyError.ts` to `dist/pithyError.d.ts` and break the `./src/*` deep-import surface. `tsc` mirrors the tree exactly, so `@pithy-sh/core/src/error/pithyError` keeps resolving to the same path it always named.
  
  **The import path an adopter writes has not changed.** `exports` still keys on `./src/*`; it resolves onto `./dist/*.js` and `./dist/*.d.ts` now instead of onto the TypeScript. Source still ships, because the declaration and source maps point back into it — stepping into the kit lands on the file it was written in.
  
  Two gates were added rather than assumed. `bun run clean-room` imports the packed kit with plain `node` and requires a declaration beside each module; pointing one package's `exports` back at raw TypeScript fails it with the original error. And `bun run verify-published` refuses a tarball that carries no build, or a published module with one half of its pair — a `.js` with no `.d.ts` is an `any` in the adopter's editor, and a `.d.ts` with no `.js` is a type that cannot be imported.

- [#484](https://github.com/pithy-sh/pithy/pull/484) [`800abda`](https://github.com/pithy-sh/pithy/commit/800abdaae3ef4b584c3b0060642d49ebd098fa67) Thanks [@kingmesal](https://github.com/kingmesal)! - `zod`, `kysely` and `hono` are peer dependencies now, so you and the kit share one copy.
  
  They were plain dependencies, which meant an adopter who imports them directly — and anyone writing their own schemas or queries does — could end up with a second copy. Two copies of a package whose classes carry private members are two different types, and the compiler says so in a way that names neither the package nor the duplication:
  
  ```
  Type 'Kysely<any>' is not assignable to type 'Kysely<any>'.
    Property '#private' refers to a different member that cannot be accessed from within type.
  ```
  
  Both paths read identically unless you compare them character by character. A dependency is the kit saying "I need some copy of this"; a peer dependency is the kit saying "you and I must share one", which is the true statement and the one npm, pnpm and bun all act on by installing it once, at the top, where your own import finds it too.
  
  **Nothing to do in most projects.** Your installer resolves the peer on the next install. If you already declare these, check the range matches — `zod@^4.4.0`, `kysely@^0.29.0`, `hono@^4.13.2`.
  
  `@hono/zod-validator` and `kysely-d1` are deliberately not peers: their types do not cross the published boundary, and each depends on `hono` and `kysely` itself, so the copy that matters is already the shared one.
  
  **`pithy doctor` reports a duplicate now**, with the directories each copy was resolved from, because the symptom is otherwise unreadable. It resolves rather than scanning, so what it answers is whether the kit and your code agree on which copy — and it never fails the exit, since a second copy can be deliberate.

- [`3dfe5a7`](https://github.com/pithy-sh/pithy/commit/3dfe5a703a200eaeedba2e54677bf1623053331c) Thanks [@kingmesal](https://github.com/kingmesal)! - A release is now driven from outside the workspace before it ships.
  
  Three defects reached the registry in one day and not one was visible from inside this repository. `workspace:*` published unrewritten, so twenty of twenty-two packages could not be installed — in a workspace that range resolves perfectly. `pithy ui add` crashed on the manifest `pithy init` had just written, for any adopter whose resolver landed below zod 4.4.0 — the lockfile here resolves above it. The `pithy` binary is raw TypeScript behind a `bun` shebang — Bun is always installed here. Every gate that existed asserted about the checkout.
  
  `bun run clean-room` packs what would be published, installs it into an empty directory with nothing else on disk, and runs the commands an adopter runs first. Kit packages are overridden to their own fresh tarballs, so it tests the release being cut rather than the one before it.
  
  **`--floors` is the half that matters most.** A range is a promise about every version in it, and nothing tested the bottom of ours. Pinned at its declared floor, the kit died on `z.codec is not a function` — the API the entire data layer is built from, absent below zod 4.1.0. No amount of reading manifests would have found that; installing at the floor found it on the first run.

- [#485](https://github.com/pithy-sh/pithy/pull/485) [`c8e45ba`](https://github.com/pithy-sh/pithy/commit/c8e45baeac30231559ba53dba4b7b9a4a10cd46a) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add` declares the capability on the Worker that composes it, and refuses a choice it cannot write.
  
  **A capability now lands in `apps/<worker>/package.json`.** The import goes into that Worker's `pithy.config.ts`, so that is what depends on it — which is where `pithy init` already puts `@pithy-sh/core` and where `pithy ui add` already writes. Declared only at the root, it resolved by hoisting, and under a package manager that does not hoist it was not linked beside the Worker at all: a fresh sequence of adds failed part-way and then succeeded on a retry, because the failed run left the package on disk. A first-day failure nobody could reproduce afterwards. The install still runs at the root, where the lockfile is; only the declaration moved, at the range the root resolved.
  
  It also makes the Worker's manifest true. The composed config is per-Worker by design — two Workers are meant to compose different sets — and one shared root dependency list cannot say what either is made of.
  
  **`pithy add payments --set billingSubject=organization` is refused rather than written.** That mode needs a `resolveSubject` seam saying which organization a caller is acting for; the capability refuses to assemble without one, deliberately, because a capability that guessed would key a company's plan to whoever signed in first. `pithy add` renders JSON and cannot render a function, so it was writing the one composition the kit is designed to reject — and since every command begins by loading the config, the add bricked the project. It now stops at the flag and names the two steps.
  
  Capabilities can declare this themselves: a manifest's `configOptions[].choicesNeedingCode` maps a choice to the sentence explaining what to do instead.

- [#488](https://github.com/pithy-sh/pithy/pull/488) [`8ed1f95`](https://github.com/pithy-sh/pithy/commit/8ed1f958925f6987a1cc357225631b56221d5621) Thanks [@kingmesal](https://github.com/kingmesal)! - A refusal never offers a value the next refusal rejects.
  
  Making `billingSubject=organization` unwritable left the message telling you what to pass still naming it: `pithy add payments --json` answered `Pass --set billingSubject=user or --set billingSubject=organization`, and passing the second was refused. The interactive prompt had the same gap, offering it in the select.
  
  Both now offer only what composes. The prompt withholds such a choice rather than listing something unselectable, and says what it would take — `organization` is the mode a B2B project is looking for, and a list that simply lacks it reads as "unsupported" instead of "needs one line you have to write".
  
  The rule, written down in `docs/commands/add.md`: **a scaffolded stub is right when the missing value is data, and a refusal is right when it is behavior.** `pithy add secrets` writes an empty registry with a comment, because an empty registry is a valid state you fill in; there is no equivalent for `resolveSubject`, because a resolver returning nothing loads and then silently denies every entitlement gate.
- Updated dependencies [[`9579441`](https://github.com/pithy-sh/pithy/commit/9579441c0cd49bb690f21451a8ec07460e1220d9), [`24d3245`](https://github.com/pithy-sh/pithy/commit/24d32459145ccedd8b2c3b6cf715646acdfdabaa), [`800abda`](https://github.com/pithy-sh/pithy/commit/800abdaae3ef4b584c3b0060642d49ebd098fa67), [`c8e45ba`](https://github.com/pithy-sh/pithy/commit/c8e45baeac30231559ba53dba4b7b9a4a10cd46a), [`8ed1f95`](https://github.com/pithy-sh/pithy/commit/8ed1f958925f6987a1cc357225631b56221d5621)]:
  - @pithy-sh/cloudflare@0.1.3
  - @pithy-sh/core@0.1.3
  - @pithy-sh/email@0.1.3
  - @pithy-sh/secrets@0.1.3
  - @pithy-sh/turnstile@0.1.3
  - @pithy-sh/ui-react@0.1.3

## 0.1.2

### Patch Changes

- [`b8673f3`](https://github.com/pithy-sh/pithy/commit/b8673f3a08377ecaff9f43aad600d6aae0660ef4) Thanks [@kingmesal](https://github.com/kingmesal)! - Every package installs from npm. Twenty of them did not.
  
  `0.1.0` and `0.1.1` published their dependencies on sibling packages as `workspace:*`. That is a Bun, pnpm and yarn convention, and **npm does not implement it** — measured both ways, `npm pack` leaves it verbatim from the package directory and from the repository root with `-w`. Changesets publishes through `npm publish`, so the range reached the registry unrewritten and no resolver could do anything with it. `bun add @pithy-sh/cli` failed before installing anything. Only `core` and `ui-react` worked, because they depend on no sibling.
  
  Internal dependencies now carry a concrete range, which Changesets already maintains across releases, and which still resolves to the workspace locally — a package's siblings link exactly as before.
  
  **Nothing in this repository could have caught it.** Every test here runs inside the workspace, where `workspace:*` resolves perfectly; the range is only wrong once it leaves. So the check moved to where the evidence is: `verify-published` now extracts the manifest from a real tarball rather than reading the one on disk, and fails on a workspace range in anything a consumer installs. A devDependency keeps it, because a consumer never installs one.
- Updated dependencies [[`b8673f3`](https://github.com/pithy-sh/pithy/commit/b8673f3a08377ecaff9f43aad600d6aae0660ef4)]:
  - @pithy-sh/cloudflare@0.1.2
  - @pithy-sh/core@0.1.2
  - @pithy-sh/email@0.1.2
  - @pithy-sh/secrets@0.1.2
  - @pithy-sh/turnstile@0.1.2
  - @pithy-sh/ui-react@0.1.2

## 0.1.1

### Patch Changes

- [`dfda7b2`](https://github.com/pithy-sh/pithy/commit/dfda7b25c897f3fe30ad7d498dde1216a25edc09) Thanks [@kingmesal](https://github.com/kingmesal)! - Released from CI, with provenance.
  
  Every package's first release was cut from a laptop, and a laptop has no OIDC identity to attest with — so `0.1.0` carries no provenance. This one is built and published by the release workflow over npm trusted publishing, so `npm audit signatures` can verify each tarball came from this repository, from `main`, from the workflow that claims it.
  
  No code changed. The difference is what an adopter can prove about what they installed.
- Updated dependencies [[`dfda7b2`](https://github.com/pithy-sh/pithy/commit/dfda7b25c897f3fe30ad7d498dde1216a25edc09)]:
  - @pithy-sh/cloudflare@0.1.1
  - @pithy-sh/core@0.1.1
  - @pithy-sh/email@0.1.1
  - @pithy-sh/secrets@0.1.1
  - @pithy-sh/turnstile@0.1.1
  - @pithy-sh/ui-react@0.1.1

## 0.1.0

### Minor Changes

- [#314](https://github.com/pithy-sh/pithy/pull/314) [`5d2eae2`](https://github.com/pithy-sh/pithy/commit/5d2eae2d68a3f7cb03f0bbd9164a21bf1324b414) Thanks [@kingmesal](https://github.com/kingmesal)! - Sell through Lemon Squeezy. A fourth payments rail — hosted checkout, the customer portal, signed webhooks, and reconciliation — resolving to the same entitlements as Apple, Google, and Stripe, with the merchant of record handling your tax.
  
  Apple, Google, and Stripe all leave the adopter as merchant of record: you own the tax registration, the VAT thresholds, the invoices, and the chargebacks. Lemon Squeezy owns all of it. That is the whole reason to reach for this rail, and it is a commercial difference rather than a technical one — the entitlements it produces are the same entitlements, resolved by the same writer.
  
  `rails.lemonSqueezy` turns it on, a product carries `lemonSqueezy: { variantId }`, and the credential bundle gains an optional `lemonSqueezy` block with `apiKey`, `webhookSecret`, and `storeId`. `POST /payments/webhooks/lemon-squeezy` takes the deliveries. `/checkout` and `/portal` now pick a rail from the product's declared blocks rather than assuming Stripe, and a product sold on both takes a `rail` field — which a client may name, because a rail decides who takes the money and not how much or on whose behalf.
  
  **Two things about this store are unlike the other three, and both are visible in your data.** Lemon Squeezy numbers each object type from one, so ids are namespaced in `provider_transaction_id` — `subscription:90001`, `subscription_invoice:8001`, `order:7001` — because a bare id would fuse an order and an invoice into one row. And it splits money from subscription state at the source, with no latest-invoice pointer to join them by, so a subscription writes one `role = 'state'` row carrying access and one `role = 'charge'` row per billing invoice carrying the money. Only `charge` rows fulfill a `grants` clause, so N renewals credit exactly N times.
  
  `role` is new on `pithy_payments_purchases` and defaults to `charge`, which is what every other rail writes for every row.
  
  Its webhook signature is a bare HMAC over the received bytes with no timestamp, so there is no freshness window to enforce and the verifier takes no clock — replay protection rests entirely on the existing `UNIQUE (rail, providerEventId)` insert. A refund revokes: Lemon Squeezy issues them on its own for a chargeback or a tax dispute, and the entitlement goes back with the money. A store shared between `dev` and `staging` is fenced by an environment stamp the checkout writes and the rail reads back, so one deployment never projects another's purchases.
  
  There is no client-submittable receipt. Lemon Squeezy order ids are sequential integers, so `verify` refuses rather than letting any authenticated caller claim an order by counting; purchases land through the webhook alone, and a return page shows a pending state instead of posting a receipt.

- [#140](https://github.com/pithy-sh/pithy/pull/140) [`bd6b339`](https://github.com/pithy-sh/pithy/commit/bd6b339d155ee5ec0746f42f5fb0e39d21a8f33d) Thanks [@kingmesal](https://github.com/kingmesal)! - Workflow and Durable Object logs are structured records now, not bare console lines — filterable by level and capability in Workers Logs, with errors carrying their full payload. New projects are scaffolded with a lint rule that keeps it that way, and you can turn it off.
  
  `logger.ts` has always said it: resolve the logger from the request context, never reach for `console`. Nothing enforced that, and nine calls had drifted into shipped runtime code — six of them in Workflow entrypoints, where there is no `c.var.log` to reach for and `console.log` is the shortest path to a line of output. Those six were the only observability a Workflow run had, and every one of them was an unstructured string: no level to filter on, no name to scope to a capability, no instance to correlate by, and a caught `PithyError` arriving as prose rather than lifted into the typed `error` field with its payload.
  
  `plugins/no-console.grit` is the gate, and `plugins/no-process-io.grit` is the same rule for `process.stdout` and `process.stderr` — the Node habit that reaches for a stream instead of a logger. Biome's own `suspicious/noConsole` matches the same code and is deliberately not used: its message is fixed and names no replacement, and a rule that only prohibits gets suppressed by the next person who needs a line of output. Both plugins match the member access rather than the call, so `items.forEach(console.log)` and `const sink = console.error` are caught alongside `console.log(x)`. Two files are exempt, and in both `console` *is* the implementation: `logger/local.ts` sinks to `console.error` and `logger/worker.ts` emits through `console.log`, which is how a record reaches Workers Logs at all.
  
  `bindWorkflowContext` is the Workflow peer of `bindRequestContext`. A run has no method or path; it has an instance id, and that is what anyone reading Workflows Logs searches by.
  
  `pithy init` scaffolds both plugins and both `biome.jsonc` entries into a new project, scoped to the Worker's own `.ts` source. Those files are yours — narrow them, widen them, or drop an entry and delete its plugin with it. Pithy ships the practice; the code is yours.
  
  `readCohort` and `resolveActivity` in `@pithy-sh/testers` take an optional `Logger`, so a degraded activity read is correlated to the request or the run that asked for it rather than surfacing as an orphaned line. Both default to the no-op logger, so no existing call changes.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - the dev secrets file is a first-class citizen of the CLI. `.dev.vars` is env bindings again.
  
  `pithy init` writes `.dev.secrets.example.jsonc`. `pithy add <capability>` mints that capability's generatable secrets into the dev secrets file as version-1 envelopes instead of `.dev.vars` — the declaration and the minting are unchanged, only the destination. `pithy seed` seeds the file into the local `SECRETS` D1, deriving each secret's destination from the registry's `backend` and never from the file. `pithy dev` seeds before any Worker starts, for the same reason it wires the shared `.dev.vars` link before starting: a store filled after startup missed the session's first sign-in. All three call one seeder, so there is one seeding path rather than three that drift.
  
  The file is written `0600` on creation **and on every rewrite**. An atomic write is a rename, so the mode that survives is the temp file's — `writeFileAtomic` now takes the mode and applies it before the rename, or the second write would silently widen a file holding OAuth client secrets back to the umask default.
  
  Writes merge and never replace. The file is hand-edited, so a write re-parses the adopter's own JSONC and edits that tree: comments survive, trailing commas survive, and a value already there is never overwritten.
  
  Migration is told, not enforced. Nothing rewrites an existing project's `.dev.vars`. A secret still sitting there is left exactly as it is — not moved, and not minted a second time beside it — and `pithy doctor` names it, says where it belongs, and repeats itself every run until it moves. It does not fail the exit: every project that predates this file has misplaced secrets by definition, and an upgrade that turns a green `pithy doctor` red in CI over a file that still works is a surprise, not a diagnosis.
  
  `pithy doctor` also reports the standing states no run should repeat: declared secrets with no value that nothing can honestly mint, names in the file no capability declares, and a secrets file readable by anyone but its owner.

- [#254](https://github.com/pithy-sh/pithy/pull/254) [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729) Thanks [@kingmesal](https://github.com/kingmesal)! - A deployed Worker gets its Secrets Store bindings.
  
  An adopter's Worker never got a `secrets_store_secrets` stanza. Nothing wrote one, for any environment, at any point — every writer in the kit targeted a kit-internal host Worker, never `apps/<worker>/wrangler.jsonc`. So a project deployed to staging or prod and the Worker booted without `SECRETS_ENCRYPTION_KEYS`, failing the way an unprovisioned local Worker does, at the first request, with no message anywhere:
  
  ```
  {"error":{"message":"Missing required bindings: secret:SECRETS_ENCRYPTION_KEYS"}}
  ```
  
  **The skip was right and the outcome was wrong.** `core/src/capability/bindings.ts` says why `pithy add` cannot write the entry: it needs a `store_id` and a `secret_name` that do not exist until an account has been reached, and "telling anyone to add one of these to `wrangler.jsonc` sends them somewhere the value does not exist". That was a decision about *when*, and it was implemented as a decision about *whether*. The thing being deferred to did not exist.
  
  It does now, and two commands reach it. `pithy provision --env <name>` writes the stanza as it wires the environment. `pithy secrets provision` writes or corrects it for every declared environment once the entries certainly exist — the five cases `ensureSecretsStoreId` cannot resolve at `add` time, and every project that predates the stanza existing at all. Both upsert by binding, so an existing entry is corrected rather than duplicated, and a binding the registry does not declare is left exactly where the adopter put it.
  
  **`dev` is excluded deliberately, and the reason is in the source.** Local dev materialises every `cf-secrets-store` secret into the generated `.dev.vars` ([#179](https://github.com/pithy-sh/pithy/issues/179)), so a stanza there would name store entries a local run never reads.
  
  **A declared secret whose entry has not been created is reported, not bound.** Wrangler refuses a config naming an absent entry, so binding one would turn a single missing value into a failed deploy of the whole Worker. `pithy provision` names it and the command that creates it.
  
  Not closed here: `pithy add secrets` does not write the stanza at the moment it resolves the store id, and `pithy doctor` does not yet report a `cf-secrets-store` registry secret with no binding in a deployed stanza. Both remain on [#238](https://github.com/pithy-sh/pithy/issues/238).

- [#261](https://github.com/pithy-sh/pithy/pull/261) [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c) Thanks [@kingmesal](https://github.com/kingmesal)! - `doctor` reports a deployed environment that binds no Secrets Store entry, and provisioning stops binding only half of them.
  
  Two things were left open when the stanza writer landed. Both close here.
  
  **`pithy doctor` names a `cf-secrets-store` registry secret with no binding in a deployed stanza**, and names the command that writes it. That is the safety net for every project that predates the stanza existing at all — including the adopter who found this by reading their own `wrangler.jsonc` and asking where the binding was. Until now the only thing that reported a missing binding was the Worker's own response to its first request:
  
  ```
  {"error":{"message":"Missing required bindings: secret:SECRETS_ENCRYPTION_KEYS"}}
  ```
  
  It reads files only and never asks the store. Whether an *entry* exists is provisioning's question, and a declared secret whose entry has not been written is reported rather than bound, because wrangler refuses a config naming an absent entry. `dev` never appears, and not by being filtered: the environments walked are the ones the project declares, and local dev materialises these secrets into each Worker's generated `.dev.vars` instead. It reports and never fails the exit — a project that has composed `secrets` and not yet provisioned is a step not yet taken, not a contradiction.
  
  **And the writer was binding the master key and nothing else.** `workerSecretRegistry` read the `secrets` capability's own slice rather than the aggregate every capability contributes, so a `cf-secrets-store` secret declared by `auth`, or by the adopter's own `app` capability, got a binding from no command at all — the dashboard's `CONNECTION_KEY_ENCRYPTION_KEY` and `RELEASE_INGEST_SECRET` among them. It now reads the same aggregate the Worker composes and `pithy seed` already resolves against, so the Worker boots with the bindings it will actually read rather than failing at the first read of one. Composing `secrets` is still the gate: a Worker with no store to read from has nothing to bind.
  
  Which registry entries need a binding is one predicate now, shared by the writer and the check — so a `doctor` that reported a binding provisioning would never write, or missed one it would, is not a state the two can reach.

- [#254](https://github.com/pithy-sh/pithy/pull/254) [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729) Thanks [@kingmesal](https://github.com/kingmesal)! - A feature environment gets its secrets.
  
  `pithy provision --feature` created a real, deployable environment — D1, KV, R2, environment-scoped script names, service bindings — and touched secrets not at all. So a feature Worker composing `secrets` deployed and failed on its first request:
  
  ```
  {"error":{"message":"Missing required bindings: secret:SECRETS_ENCRYPTION_KEYS"}}
  ```
  
  Worse than the same gap in staging, because the adopter chose staging. A feature environment is created by pithy, from a branch name, with every other resource wired automatically — so there was no reason to think secrets were the one thing to arrange by hand, and nothing said so.
  
  **A feature gets its own master key, and teardown takes it.** `pithy secrets deprovision` preserves a key unless explicitly asked, because losing it orphans every secret encrypted under it. For an ephemeral environment that reasoning inverts: nothing outlives the feature, so the key is the feature's and goes with it. `pithy feature destroy` removes every entry the feature could have named, by recomputed name, and leaves staging's and prod's alone — asserted, because the account's Secrets Store is flat and the name is the only partition there is.
  
  **`ManagedEnvironment` does not widen, and the argument is recorded in the source.** Since [#241](https://github.com/pithy-sh/pithy/issues/241) that type *is* the set the project declared, and everything iterating it multiplies with it — most of all a manager Worker with its own D1 and its own rotation cron, per environment. One per open pull request is not a cost a branch should carry. So the feature takes the narrow route: a key of its own and the bindings that reach it, and none of the durable machinery. The consequence is stated where an adopter meets it — a feature has no manager, so a secret it needs beyond the master key is reported as unbound with the command that creates it.
  
  **A `global` secret is bound, never copied.** It is one account-level value every environment binds; minting a feature's own would be a second copy of a value defined as one.
  
  The writer underneath is shared. `ProvisionScope` gained `secretEntry(secret, scope)`, so an entry name comes from the same object the resource names and the wrangler stanza do, and `applyProvisionedEnv` writes the `secrets_store_secrets` stanza for whichever scope it was handed. A declared secret whose entry has not been created is **reported rather than bound**: wrangler refuses a config naming an absent entry, so binding it would turn one missing value into a failed deploy of the whole Worker.
  
  Both provisioning writers now emit through the one JSONC printer ([#249](https://github.com/pithy-sh/pithy/issues/249)) rather than a raw `stringify`, and `src/ci/jsoncWriters.test.ts` states that as a rule about the call rather than a list of files — the gate that would have caught this one, which did not exist when [#249](https://github.com/pithy-sh/pithy/issues/249) landed.

- [#254](https://github.com/pithy-sh/pithy/pull/254) [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy provision --env <name>` — the lifecycle step that was written for feature environments and never for the ones a project ships to.
  
  A project scaffolded, wired and migrated by pithy could not be deployed. `pithy add` runs the Worker's *dev* migrations, `pithy migrate --env prod` queries a database it assumes exists, and `pithy deploy` provisions nothing — so `apps/<worker>/wrangler.jsonc` declared `"database_name": "<project>-staging-db"` with no `database_id`, in every environment, and stayed that way. The first deploy failed inside wrangler, on a field the adopter never knew they were meant to fill in, after four commands had all succeeded.
  
  The provisioner was never the missing part. `pithy provision --feature` already resolves the Worker set, creates one resource per binding name, writes the ids into each Worker's own config and migrates. What was missing was the command, and the naming.
  
  **`ProvisionScope` is the naming, and it is why this is one object rather than two arguments.** A scope carries both the names a run composes and the `env.<name>` stanza it writes them into. `environmentScope(project, env)` gives `<project>-<env>-<thing>`, so a name's environment segment is always the stanza the name lives in; `featureScope(identity)` gives `<project>-f<issue>-<slug>-<thing>`, with the `f<issue>` marker instead of an environment because a feature *is* one. `provisionScope.test.ts` asserts that property over every scope, project, binding and kind, in both directions.
  
  That closes a hazard that was reachable before it: `pithy provision --feature --env staging` composed `<project>-f<issue>-<slug>-db` and wrote it in as staging's `DB`, in a checked-in `wrangler.jsonc`, then ran a remote migrate against it. Nothing refused it. **`pithy provision --feature` no longer takes an `--env`** — the combination cannot be expressed, rather than being on a list of things not to do.
  
  `pithy provision` is idempotent and **adopts**: every resource is matched by name before it is created, so a re-run is a no-op and a database made by hand under the right name is taken up rather than shadowed by a second. It writes a D1's `database_name` beside its `database_id`, because `pithy add` proposes the name offline and provisioning is the step that makes the proposal true. It creates the stanza when it is absent, so an environment declared after scaffolding needs no hand-editing. Seeding is off unless `--seed` is passed.
  
  **`pithy deploy --env <name>` refuses** when a binding has no resource behind it, naming the command that creates one — before anything is built or spawned. A deploy that silently created account resources would be hard to review, and these are the ids that land in a pull request.
  
  Production takes an exact, environment-naming phrase that `--yes` never replaces, and there is no `pithy deprovision`: staging and production are not disposable, and the one-word difference between them and a branch is not a difference a flag should carry.

- [#254](https://github.com/pithy-sh/pithy/pull/254) [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729) Thanks [@kingmesal](https://github.com/kingmesal)! - A project declares which environments it has, and three parts of the CLI stop guessing.
  
  Nothing said. The set existed only as `env.<name>` stanzas in each Worker's `wrangler.jsonc` — per Worker, so two Workers in one project could disagree with nothing reconciling them — while `ManagedEnvironment` held a closed enum of `staging` and `prod` and `seed.productionEnvironments` invited a project to name a third. An adopter adding `env.live` got `pithy migrate --env live` working, `<project>-live-db` created, and `pithy secrets provision` skipping it: no master key, no manager, no store entry, silently, until the first request.
  
  The root `pithy.config.ts` now carries `environments`, defaulting to `["staging", "prod"]`. `pithy init` asks with that default — one keypress for the common case, and no line written into the config, because a declaration that repeats the default says nothing. A non-interactive `init` takes the default and is byte-for-byte what it always was. The list is ordered, least-production first: that is the order provisioning walks, and the last entry is the one a `global` account-level secret is written through, which used to be the literal `prod` even for a project that had none. `dev` cannot be declared — it is local, it is the top-level wrangler stanza, and it always exists. `global` stays reserved.
  
  **Declared and managed are one set, deliberately.** `ManagedEnvironment` is no longer a closed enum; it is the declaration. The cost is named rather than hidden: everything that iterates the set multiplies with it, and the largest item is a manager Worker per environment with its own rotation cron, so a project declaring five environments gets five managers. The alternative — a second, smaller "but only these are managed" list — is the bug restated, because an environment that deploys and is not managed is one whose secrets have no master key, which is exactly the silence `live` was already in. So declaring an environment is what costs a manager, and that is the one decision, in the one place `pithy doctor` can see it.
  
  `--env` refuses an environment the project does not declare, by name, listing the ones it does. `pithy init` and `pithy worker add` generate each Worker's `env.<name>` stanzas from the declaration rather than a hardcoded pair, with their binding arrays empty — a stanza that asserts nothing is the honest shape, and an existing project's scaffolded stanzas keep working untouched.
  
  **A fresh `init` still writes those stanzas**, and that is a decision with a reason in the source. `pithy add <capability>` writes bindings into the stanzas that exist and creates none, so a project scaffolded without them would have its very next `pithy add auth` bind `dev` alone and leave staging and prod silently unbound — a worse silence than the one this closes. Provisioning owning the stanza is right and is the follow-on work.
  
  `pithy doctor` gains an `Environments:` block and an `environments` key in `--json`. It reports a Worker whose stanzas disagree with the declaration, and — separately, because the remedies are opposite — a declaration changed **after** provisioning: an undeclared stanza still carrying resource ids. That one is never applied. `<project>-<env>-<thing>` is recomputed and never stored, so changing an environment name does not rename a database; it orphans it, exactly as renaming `name` does. The report names the ids and stops. A stanza whose bindings carry no ids is read as not provisioned rather than as broken.

- [#254](https://github.com/pithy-sh/pithy/pull/254) [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729) Thanks [@kingmesal](https://github.com/kingmesal)! - A feature's provisioned ids never touch a tracked file.
  
  `pithy provision --feature` wrote feature-scoped ids into `apps/<worker>/wrangler.jsonc` — tracked, committed, and impossible to gitignore, because it is the project's real config. In CI that is correct as designed: the checkout is throwaway, wrangler reads the stanza, the job ends, nothing is committed. Everywhere else it was an expectation rather than a guarantee. A developer in a feature worktree carried a modified tracked file they had not edited, with nothing saying it must not be committed; `git add -A` put ids for since-deleted resources onto `main`. And `pithy feature destroy`, which reverses every other thing provisioning does, did not reverse the edit — the one part that outlived the feature.
  
  **The fix is a shape, not a warning: a provisioning run never writes a file a checkout tracks.**
  
  `ProvisionScope` gained `source` — is this environment's config source, or a build artifact? A declared environment's ids are long-lived facts about the repository and belong in the tracked file, under review, in a pull request a human reads. A feature's are facts about one job. So the same object that answers "what is this called?" and "which stanza does it go in?" answers "which file?", because those three answers have to agree.
  
  A feature's config is generated at `apps/<worker>/.wrangler/pithy/wrangler.feature.jsonc`, regenerated from the tracked file on every run so it cannot drift from it. `.wrangler/` has been in the scaffolded `.gitignore` since the first release and is ignored at any depth, so there is no new ignore rule and nothing for an existing project to adopt — which is the point: a rule existing projects lack would have left them exactly where they were. `main` is rewritten to an absolute path, because wrangler resolves a config's paths relative to the config file.
  
  One resolver decides which bytes describe an environment, and `migrate`, `seed` and `deploy` all use it; `deploy` passes it to wrangler as `--config`. `feature destroy` now has nothing to reverse, and a feature abandoned without teardown strands nothing.
  
  The gate is the sentence: after `pithy provision --feature`, every path whose bytes changed is one the scaffolded `.gitignore` already covers, and the Worker's own `wrangler.jsonc` is byte-identical — with a non-vacuity check, so "wrote nothing tracked" cannot pass by writing nothing at all.
  
  Worth stating: `pithy env` reports what a Worker's tracked config declares, so a feature environment does not appear in it.

- [#254](https://github.com/pithy-sh/pithy/pull/254) [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729) Thanks [@kingmesal](https://github.com/kingmesal)! - Provisioning is one command: `pithy provision --env <name>` or `pithy provision --feature`.
  
  Both create an environment's Cloudflare resources, write the ids into each Worker's config, and migrate. They differ only in **how the target environment is named** — declared in the root `pithy.config.ts`, or derived from the checked-out branch. That is a flag, not a different verb.
  
  The safety lives in the scope rather than in the spelling. A `ProvisionScope` carries the resource naming **and** the `env.<name>` stanza the ids are written into, as one value — so a feature-named resource landing in a declared environment's stanza of a checked-in config is unexpressible rather than merely refused. Nothing about that depends on which words were typed, which is what leaves one command free to carry both modes.
  
  `pithy feature` is `create`, `sync` and `destroy`. All three derive the feature from the checked-out branch, so provisioning was the only verb there that a flag on `pithy provision` could say better.
  
  **Exactly one of the two flags is required, and neither is ever inferred.** Passing both, or neither, is refused at the flag — before the working directory is read, before a config is loaded, and before any Cloudflare client exists, which is why the refusal reads the same outside a project as inside one. `--feature` is never derived from "the branch looks like a feature branch": an implicit mode switch on branch shape is how someone provisions the wrong thing while reading a command line that says nothing about it.
  
  **The two modes have opposite persistence semantics, so every run says which it did and where.** `--env` writes `env.<name>` into the tracked `wrangler.jsonc` — long-lived ids a human reviews in a pull request. `--feature` writes a generated config under the already-ignored `.wrangler/` — one job's output, rebuilt every run, never committed. A single flag that flips whether output is committed will eventually surprise someone:
  
  ```
  Wrote 3 ids into apps/board/wrangler.jsonc. Commit them.
  Wrote 3 ids into apps/board/.wrangler/pithy/wrangler.feature.jsonc. Ignored, and rebuilt on the next run.
  ```
  
  `--json` carries the same answer as `configs` and `committed`, so a pipeline reads it rather than infers it. That is what keeps the standing rule checkable rather than remembered — **a CI build process never commits back to the repository**: a pipeline runs `--feature` and has nothing to commit. The gate is the sentence: a run names every file it wrote, every file whose bytes moved is one it named, and `committed` is exactly whether those paths are tracked.
  
  **`feature` is now refused as a declared environment.** It was legal to write `environments: ["feature"]`, which gave one wrangler stanza two owners — a tracked file provisioning wrote and a generated file every other command read. It stays a legal environment *name*, because it is a real stanza key; it is the declaration that is refused, the way `dev` and `global` are. So `--env` cannot reach a branch's environment and `--feature` cannot reach a declared one, in both directions, by construction rather than by check.

- [#261](https://github.com/pithy-sh/pithy/pull/261) [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy deploy` refuses an environment that answers on an origin nothing declares, and a declared domain closes `workers.dev`.
  
  **Every origin a deployed Worker answers on is one its configuration names.** That is the invariant, and nothing enforced it. Anything derived from an environment's public origin — an auth `baseURL`, an OAuth callback, a magic-link URL, a CSRF allowed-origin — has to answer "what is this environment's origin?", and when the config answers nothing every caller invents one. The first adopter shipped the dangerous invention: a staging deploy that emailed real users magic links into **production**.
  
  Two shapes are refused, at `pithy deploy --env <name>`, before anything is built or spawned — the same shape as its refusal of a binding with no id.
  
  **No origin at all.** No `domains` declaration, no `routes` pattern, no `vars.BASE_URL`. The refusal names the Worker, the environment, and the edit: declare `domains.<env>`, or set `vars.BASE_URL`. Two answers because `WorkerDomains` has keys for `staging` and `prod` only, and telling a project on a custom declared environment to declare a domain would send it to a config that would not validate.
  
  **`workers.dev` left open beside a custom domain.** A Worker with a declared domain still answers on `<name>.<subdomain>.workers.dev`: wrangler's `workers_dev` defaults to `true` and declaring `routes` does not change it, and `preview_urls` then follows `workers_dev`, so every deployed version is reachable there too. On that second origin `vars.BASE_URL` names the other host — so OAuth callbacks and magic links point away from the host in use — and the CSRF same-origin gate refuses exactly the requests that establish who you are. Reachable, and broken in that half. Anything bound to the hostname rather than the script, a WAF rule or an Access policy or a per-hostname rate limit, does not apply there at all.
  
  So `pithy init` and `pithy worker add` now write `"workers_dev": false` beside every domain they declare — visible and diffable, in the same file the route and `BASE_URL` are generated into. Unlike those two it is written only when the key is absent: **the fault is the absence of a decision, not the decision.** A team that wants the `workers.dev` URL for staging until DNS is cut over writes `"workers_dev": true`, and a named origin satisfies the invariant exactly as a domain does.
  
  `workers.dev` is therefore supported rather than refused, and the answer to "is it derivable?" is that it must be *stated*: an adopter with no custom domain sets `vars.BASE_URL` to their `workers.dev` URL, which is the one place an origin comes from and the one the resolver already reads. What dies is the third state, where the origin is neither declared nor derivable and each caller guesses.
  
  `pithy doctor` reports both faults so they are findable before a deploy is attempted. Only the `workers.dev` one fails the exit: it is a live origin this repo's own config does not name, established from that config alone. Having no origin yet is the state every project is in before it has a domain, and failing it would turn `pithy doctor` red on day one for everyone.
  
  A feature environment is exempt. It is ephemeral, has no declared domain by design, and `workers.dev` is how it is reached.

- [#261](https://github.com/pithy-sh/pithy/pull/261) [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c) Thanks [@kingmesal](https://github.com/kingmesal)! - No capability asks an adopter to write down an origin.
  
  `originFor` landed the derivation; nothing scaffolded it and every capability still shipped a URL as its default, so `pithy add auth` wrote `baseURL: "https://api.example.com"` into a config that had no other answer. `pithy init` now scaffolds the shape the first adopter arrived at by hand:
  
  ```ts
  const DOMAINS = { /* staging, prod */ };
  export const PUBLIC_ORIGIN = originFor(compositionEnvironment(), DOMAINS);
  const config = { domains: DOMAINS, capabilities: [ … ], app };
  ```
  
  Hoisted, because the origin has to exist before the capabilities that take it are constructed — and `domains: DOMAINS` beside them is the same object, so there is one declaration with two readers. The domain prompt fills that const rather than inserting a second `domains` key, which is what the previous writer would have done to a config carrying one.
  
  A manifest option whose value is an origin now names a **constant** rather than stating a URL, and `pithy add` and `pithy upgrade` both render it unquoted. The vocabulary is closed — a manifest names `publicOrigin`, never an expression — for the same reason a capability's own name is constrained: a manifest is third-party data written into the adopter's TypeScript. A `--set` override still wins, and a project scaffolded before the constant existed keeps the literal rather than being handed an identifier nothing defines.
  
  `auth.baseURL`, `email.baseUrl` and `testers.baseUrl` derive. The gate found the third: the issue named three capabilities and the fourth was sitting there unreported. `controlplane.issuer` deliberately does not — it is an identity, not an address, and a connection minted in staging must stay verifiable in production — and it is the one named exemption on a gate that fails any other origin-shaped default.

- [#261](https://github.com/pithy-sh/pithy/pull/261) [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c) Thanks [@kingmesal](https://github.com/kingmesal)! - Write every binding a capability requires, so a scaffolded project boots.
  
  `pithy init`, `pithy add email`, `pithy add auth`, `pithy dev`, `curl /health` — the shortest path through the product, in the order the docs teach it — answered `500` on **every** route. `@pithy-sh/auth` requires `ratelimit:AUTH_RATE_LIMITER` and `@pithy-sh/email` requires `workflow:EMAIL_SENDER`, both non-optional, the composition correctly refused to assemble without them, and nothing wrote either one. Because it is every route, `/health` failed too, so the error named a binding and never the capability behind it.
  
  Both are now written by `pithy add`, per environment. A rate limiter is a policy with no resource behind it, so it lands at 100 requests per 60 seconds and is yours to tune. A Workflow entry names the capability's host across scripts — `<project>-<env>-<capability>-<job>` in `<project>-<env>-<capability>` — which is derivable offline, so the binding exists before `pithy <capability> provision` deploys the host. `vectorize` and `secret` stay unwritten and stay in `notes`: wrangler refuses a `vectorize` entry with no `index_name`, and a Secrets Store entry has no array in `wrangler.jsonc` to sit in.
  
  `isWrittenBinding` in `@pithy-sh/core` is the rule, and `capabilities/requiredBindings.test.ts` is the gate over it: a capability requiring a kind that neither `add` writes nor a provision command creates fails CI rather than a request. `project/scaffoldBoot.test.ts` runs the whole path — scaffold, add, compose, `GET /health` — with the Worker's env built from the files the commands wrote and nothing else, which is the gap the defect lived in.
  
  `pithy add` and `pithy upgrade` now write bindings through one function rather than two copies "kept in lockstep by intent". The two had already drifted: `add` stamped a capability's `remote` flag and wrote the Workers AI binding, `upgrade` did neither.

- [#261](https://github.com/pithy-sh/pithy/pull/261) [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c) Thanks [@kingmesal](https://github.com/kingmesal)! - A failed `pithy ui add` leaves the project as it found it.
  
  `runUiAdd` wrote its whole template and *then* composed the app to derive the asset allowlist, so a composition that threw left the files written and the wiring absent. The retry was refused by the command's own guard — `pithy ui add` declines a Worker that already carries a front end, which is correct and deliberate, and could not tell a finished front end from one this command had abandoned a minute earlier. The adopter was told the thing was done, by the run that failed to do it, and the way out was deleting files by hand and working out which ones were the template's.
  
  Two changes, and both are needed. The allowlist is derived **before** anything is written: `wireAssets` takes the patterns rather than composing them, so the step most likely to throw throws first. And every write runs under `withRollback`, because ordering alone only removes the failure someone has already met — the next step added goes back on the end of the list. Stated over the outcome, the property survives the next step.
  
  `withRollback` (`project/rollback.ts`) is the primitive: snapshot the files a run may touch, restore them if it throws, and remove the directories it had to create. `pithy worker add` has done this by hand since [#158](https://github.com/pithy-sh/pithy/issues/158) for the one directory it creates; this is that, for a command that edits files an adopter already owns. An unreadable path refuses the run up front rather than being recorded as absent — recorded as absent, the rollback would delete it.
  
  The genuine refusals are untouched: a Worker that really has a front end is still refused, and a second framework in one Worker still refused outright.

- [#266](https://github.com/pithy-sh/pithy/pull/266) [`014d475`](https://github.com/pithy-sh/pithy/commit/014d475d28aa4d59652f70347aad389a901c3ff5) Thanks [@kingmesal](https://github.com/kingmesal)! - A declared origin with nothing serving it is a fault, `pithy worker sync` writes the route, and a deploy that reaches nothing is a failure.
  
  **Every origin a config names has something in that config configured to serve it.** That is the other half of [#253](https://github.com/pithy-sh/pithy/issues/253)'s invariant, and nothing asked it. The consequence was that `pithy doctor` handed out a remedy which took the Worker down and then reported the result as healthy.
  
  The path: an adopter declares `domains` in `pithy.config.ts` any way other than an interactive `pithy init` — a `--json` scaffold, a CI run, or the documented hand edit that adds an environment. `applyDomains` is the only thing that writes the `custom_domain` route a declaration implies, its one caller was the interactive domain prompt, and `askDomains` returns nothing at all when a session is not interactive. So the declaration exists and no route does. Doctor then reports `workers-dev-open` — correctly, `workers.dev` is open — and names the remedy: `"workers_dev": false`. Applying it closes the only origin that was actually serving. `doctor` exits 0, `pithy deploy --env prod` prints `Done.`, and the Worker answers at no address at all. Nothing in the toolchain ever said the word "route".
  
  **The gate now states the invariant rather than enumerating shapes.** One question is asked of the resolved address — *what in this config serves this host?* — and there are two answers: a `routes`/`route` pattern that covers the hostname (wildcards included, so a `*.example.com/*` that has served for a year is not suddenly a fault), or, for a `workers.dev` hostname, `workers_dev` not being off. The mirror image falls out of the same rule for free: a named `workers.dev` origin with `"workers_dev": false` beside it is also served by nothing. A gate keyed on `workers_dev` values would have missed both.
  
  `pithy doctor` reports the new `unserved-origin` fault by name — naming the missing route, never `workers_dev` — and **fails the exit**. `pithy deploy --env <name>` refuses before anything is built or spawned, through the same `assertOriginsDeclared` the other two faults go through. The feature-environment exemption is unchanged: it is ephemeral, has no declared domain by design, and `workers.dev` is how it is reached.
  
  **`pithy worker sync` is the non-interactive writer.** It already reconciled the app capability's Workflows and cron triggers into `wrangler.jsonc`; it now writes the route and `vars.BASE_URL` a `domains` block implies, from the same file, for every environment the declaration names or just the one `--env` names. Running it twice changes nothing, writes nothing, and says `already in sync` — `applyDomains` reports per environment whether anything moved and skips the write when nothing did. Doctor's own sentence names the command, so the fault and its fix arrive together. An origin named by a hand-set `vars.BASE_URL` was generated from nothing, so it is told to write the `routes` entry instead of being sent to a command that would report, correctly and uselessly, that it wrote nothing.
  
  **And a post-deploy probe that reached nothing is a failed deploy.** `verifyDeploy` conflated two facts: a Worker that answered without a version, and a Worker that answered nothing at all. Both were `inconclusive`, under a sentence blaming `CF_VERSION_METADATA` — so the Worker that was routed nowhere reported success and pointed the adopter at a binding that was already declared. They are now separate. Something answered and could not name a version stays `inconclusive`, because an unadopted binding is ordinary. Nothing answering is the `unreachable` arm that the status union has always declared and no code path ever returned, its detail names the address that did not answer, and it fails the command.

- [#269](https://github.com/pithy-sh/pithy/pull/269) [`f3c35be`](https://github.com/pithy-sh/pithy/commit/f3c35be709cb6f1e152b8daa84c5dea1e1d03213) Thanks [@kingmesal](https://github.com/kingmesal)! - A declared Workflow the stanza does not bind is a fault, and a deploy that would never run it is a failure.
  
  **What the app capability declares is what the environment's stanza binds.** `reconcileAppWorkflows` derives the `workflows` table and `triggers.crons` from an app capability's `workflows` map and writes them into `wrangler.jsonc`; `pithy worker sync` is its only caller; and nothing read the two halves back. So an adopter who declares a job and never runs `sync` — nothing tells them to, and nothing else runs it — gets a green `pithy doctor`, a green `pithy deploy --env prod`, and a Worker that ships with no `workflows` entry and no `triggers.crons` at all. The same structure as [#264](https://github.com/pithy-sh/pithy/issues/264) one file over: a declaration in `pithy.config.ts`, a fact in `wrangler.jsonc`, one writer, no reader.
  
  Of the three things that then go wrong, one is silent and that is the one this is for. `c.var.workflows.trigger("board/digest", …)` fails loudly — `createBackend` derives a `workflow` binding spec from every registered job, so a missing one fails `validateBindings` on the Worker's first request. A binding carrying another environment's Workflow name starts instances of the wrong Workflow. **The cron just never fires.** No request fails, no log line appears, no probe goes red, and the first sign of it is whatever the job existed to prevent.
  
  **The gate states the invariant rather than enumerating shapes.** The declaration is reduced to the table it implies — through `planAppWorkflows`, the function the writer plans with — the stanza's own app-owned table is read back beside it through the one ownership rule the writer replaces by, and the two are compared whole. A declared job nothing binds, a binding the declaration no longer names, a stale cron, and a binding pointing at another environment's Workflow are not four rules: they are four ways one comparison comes out, with one remedy. Order is not part of it, because Cloudflare reads a table and the array's order carries no meaning. A gate written as a list of forbidden shapes is how [#264](https://github.com/pithy-sh/pithy/issues/264) shipped, and this is one file over from it.
  
  `pithy doctor` reports the new `Workflows:` block, naming both sides of the comparison, and **fails the exit** — there is no day-one state to spare here, since a project that declares no Workflows has no drift to report. `pithy deploy --env <name>` refuses before anything is built or spawned. Both name `pithy worker sync`. A second fault, `unwritable-declaration`, covers a declaration that cannot be reduced to a stanza at all — a job with no `className` — and sends it to `pithy.config.ts` instead, because no command can write that one. A Worker whose `pithy.config.ts` will not import claims nothing, and a Worker with no `app` capability is not held to a declaration it does not have. Files only, offline, no account call. A **feature environment is exempt**, as it is from the origins gate: its stanza is a generated build artifact under `.wrangler/`, not the tracked `wrangler.jsonc` this reads and `worker sync` writes.
  
  **And `pithy worker sync` now reconciles an app that declares no Workflows**, where it used to return before the file was opened. Dropping the last job from `pithy.config.ts` left its binding and its cron in `wrangler.jsonc` with no command that would take them out — so the new fault would have named a command that could not answer it. What it writes is still nothing at all where there was nothing: no empty `workflows` key, which wrangler reads as a declaration, and no invented `triggers` block.

- [#272](https://github.com/pithy-sh/pithy/pull/272) [`5e93279`](https://github.com/pithy-sh/pithy/commit/5e9327927c0f59e1d94387f2880ddba0043ec600) Thanks [@kingmesal](https://github.com/kingmesal)! - An adopter can compose their own Better Auth plugins, and `pithy migrate` creates the tables those plugins need.
  
  `packages/auth/src/instance/auth.ts` hardcoded four plugins and nothing in the capability's config reached them, so an adopter who needed `organization`, `passkey`, `twoFactor`, `apiKey`, `admin` or a generic OAuth provider had two options: fork the capability, or stop using it. That is a large part of what Better Auth is, closed off by a list. `auth({ plugins: [organization()] })` is now the whole of it.
  
  **The four the kit composes are fixed, and additive is the rule.** `bearer`, `jwt`, `magic-link` and `emailOTP` are always present and are composed **first**; the adopter's list is appended. `magic-link` and `emailOTP` are the sign-in this product promises and there is no password to fall back to; `jwt` mints the JWKS the control-plane seam verifies against, and `bearer` is how a mobile client presents its credential. Better Auth merges plugin endpoints by id with the later registration winning, so "adding" one of the four would silently redefine it — a config that names one is refused at `auth()`, by name, and so is a list that repeats an id.
  
  **A plugin's tables are created, not deferred.** The kit's migration model had no path for tables an adopter introduced through a capability's plugin, and an app whose plugin queries a table nobody created fails at runtime on the first call. It needed no new path: the plugin list is in `pithy.config.ts`, which is the file `pithy migrate` already imports to collect capabilities. The auth capability asks Better Auth what schema the composed list implies, subtracts the schema its own four already imply, and contributes **one ordinary Kysely migration per plugin** — `0300_auth_0002_plugin_<id>` — beside `0001_init`, each with a tested `down`. Both halves of a plugin's schema are derived: `organization` creates `organization`, `member` and `invitation` **and** adds `active_organization_id` to `pithy_auth_sessions`, and a create-table-only reading would have shipped a schema where `setActive` fails on the first call.
  
  Three consequences worth stating. A column added to a table that already exists is **nullable** whatever the plugin declares, because SQLite will not add a `NOT NULL` column to a table with rows — Better Auth writes the value on every insert it makes, so the constraint holds where the plugin enforces it. A plugin's tables carry the plugin's own names, not `pithy_auth_*`; a collision with a table this capability owns, or between two plugins, is refused at `auth()` naming both, and a collision with a table another composed capability declares in the same D1 is refused at boot, which is the first moment anything can see both. And **removing** a plugin needs the same care as removing a capability — roll its migration back while it is still composed, then take it out of the config.
  
  **The client's surface is the adopter's to compose, and it needs no cast.** Better Auth builds a client from its own plugin list and the server's type never crosses into a browser bundle, so `organizationClient()` beside `organization()` is the answer, and `AuthInstance` is now parameterized in the plugin tuple for the one thing that genuinely needs the server's type — `inferAdditionalFields`. A typecheck-enforced test in the auth package compiles `authClient.organization.create(…)` with no cast anywhere in it.
  
  **Nothing an adopter plugs into a capability is invisible any more.** `Capability.extensions` is a new, additive, descriptive field on the composition contract — `{ kind, id, tables }` — and `pithy doctor` prints a `Capability extensions:` block from it. A composed plugin has no `package.json` for `Project capabilities:` to name it from, and it still adds routes to the Worker and tables to the database. The block is the only one in that report that is not a finding: an extension is a deliberate act, so it never fails the exit and `--terse` omits it. A capability declares its own, so the next extension point anywhere is a line in the report rather than a new check in the CLI.
  
  A project that composes no plugins is unchanged: one migration, no extensions, the same four plugins in the same order.

- [#289](https://github.com/pithy-sh/pithy/pull/289) [`e04870f`](https://github.com/pithy-sh/pithy/commit/e04870fab31169f0721e9625ef8609f66a0a9f5d) Thanks [@kingmesal](https://github.com/kingmesal)! - A failed migrate names what failed, and doctor sees a ledger row nothing declares.
  
  `pithy migrate` said, in full: *Migration run failed. Fix the migration. Run pithy migrate again.* No database, no migration, no cause — because the cause went to `detail`, which the terminal renderer never prints and the HTTP codec strips. Kysely had already named both. The runner now puts the migration, the binding it was running against, and what the runtime actually said into `message`, and keeps the throw-site half in `detail`: *Couldn't apply "0900_board_0003_broken" on DB. D1_ERROR: no such table: no_such_table: SQLITE_ERROR.*
  
  And the state behind that particular failure was not a broken migration at all. The ledger held a migration the project had deleted, which Kysely reads as a corrupted chain and refuses the whole run over. `pithy doctor` called the same database `migrations none pending ✓`, because pending is declared minus applied and a subtraction cannot see an extra.
  
  `readMigrationLedger` now asks both directions of one database in one read, and every caller takes the comparison rather than one side of it — `countPendingMigrations` is gone, replaced by `readProjectLedger`. `pithy migrate` refuses before it writes, at the same choke point that claims a database's owner; `pithy doctor` reports it on the `migrations` line and fails its exit. Both print the same sentence, from one writer: *DB records 0900_board_0002_tenant. This project no longer declares it.*
  
  "Fix the migration" is the wrong remedy for that — no migration is broken — so the action line says which case applies, from what the tool already knows. On `dev` the store is Miniflare's under `.wrangler/state` and deleting it costs a re-migrate. Anywhere else it is a database with real rows in it, where the same advice would be data loss, so the line says to restore the migration or remove its `pithy_migrations` row instead.

- [#293](https://github.com/pithy-sh/pithy/pull/293) [`d60e1da`](https://github.com/pithy-sh/pithy/commit/d60e1daefdb57d81dd1ddeb04f805b2eb23d9807) Thanks [@kingmesal](https://github.com/kingmesal)! - Key rotation goes through the seam that enforces it.
  
  The control plane has exposed `POST {basePath}/keys` since it shipped — `requireControlPlane(KEYS_ROTATE_SCOPE)`, signed with the key it replaces, audited on the adopter's own side. `pithy dashboard rotate` did not use it. It opened the adopter's D1 through `openConnectionRegistry` and wrote the same `keys` column the route governs.
  
  Not duplicated logic: both paths call core's `appendKey`, so the ordering rules were always shared. A duplicated **authority**. The safety property lived in a function rather than at a boundary, so it held for callers who remembered to use it and for nobody else — and three things followed only from the route. The grant was never checked, so a connection with no `keys:rotate` rotated anyway. The adopter's trail recorded nothing, on the one change that decides who may call them. And the CLI needed D1 write access to do ordinary work.
  
  **`rotate` now asks the management client to register the successor at the adopter's Worker**, sending the seam's address from the adopter's own row rather than trusting the client's memory of it. The CLI writes nothing. A Worker that cannot be reached fails the rotation and changes nothing, where the old path wrote the key locally, failed the ping, and left the two sides disagreeing about which keys existed.
  
  **One rule replaces the convention**, stated as a property and enforced in the registry rather than at its call sites:
  
  > The CLI adds a key to a connection only when no live key exists to sign for one through the seam.
  
  That is first connect — nothing can sign, and the Worker may not be deployed at all, so requiring a running Worker to register the key that lets anyone talk to it would be a chicken-and-egg with no exit. The same sentence covers recovery from a connection whose every key was revoked, because it is the same fact. `connectionRegistry.appendKey` refuses while anything is live, `save` may create or replace a connection but never rewrite the keys of one it is keeping, and a test asserts that no other module in the CLI opens that table at all. Revocation stays outside it deliberately: it removes trust, and revocation needing the Worker's cooperation would not be revocation.
  
  `connect --public-key` therefore registers a first key and refuses a successor while one is live, printing the call to make instead — the CLI holds no private half and cannot sign for you. Re-offering the key already registered is now an address re-point rather than a duplicate-id error, which is what that path needed to stay usable.
  
  **Two contract changes for management clients.**
  
  - `rotateKey(token, connectionId, address)` takes the seam's address and returns `{ keyId, validFrom }` — no key material, because the CLI no longer writes the key. Implementations must register at `POST {basePath}/keys`, signed with the key being replaced, and must fail rather than report a key they did not register.
  - `ConnectionHealth` gains a required, nullable `keyId`: which key answered the `ping`. **This is what proves a rotation.** The seam echoes the verifying key precisely so a client can tell which one answered, and a rotation is reported connected only when that is the new key — a ping answered by the key being replaced proves the connection, not the successor the next step would expire the old one on the strength of.
  
  That check was first written as a re-read of the adopter's row and the end-to-end run refuted it: locally the CLI's D1 handle and the Worker's are two runtimes, so a registration the Worker had just committed was invisible to a reader that had already opened the file — a correct rotation failing on a stale read, in the environment everybody tries first.
  
  `docs/CONTROL-PLANE.md` §15 now names every operation, where its write happens, and why exactly one is exempt.

- [`4611470`](https://github.com/pithy-sh/pithy/commit/46114709c054891101aa4339150e522bdc8154eb) Thanks [@kingmesal](https://github.com/kingmesal)! - Sell through Paddle. A fifth payments rail — overlay, inline or hosted checkout, coupon codes, signed webhooks, a customer portal with per-subscription deep links, and a nightly events sweep — resolving to the same entitlements as Apple, Google, Stripe and Lemon Squeezy, with the merchant of record handling your tax.
  
  `rails.paddle` turns it on, a product carries `paddle: { priceId }`, a `paddle` settings block declares the account and the publishable client token, and the credential bundle gains an optional `paddle` block with `apiKey` and `webhookSecret`. `POST /payments/webhooks/paddle` takes the deliveries.
  
  **`CheckoutRail` no longer returns `HostedSession { url }`.** Paddle's overlay and inline checkouts never leave the adopter's page, so there is no address to return — only an empty string, or a lie. `CheckoutHandoff` is a union: `{ kind: "redirect", url }` is what Stripe and Lemon Squeezy return, unchanged in every field, and `{ kind: "paddle", transactionId, clientToken, environment, displayMode }` is what a browser opens with Paddle.js. `PortalHandoff` widens the same way, so a subscription screen can render one subscription's cancel and update-payment-method links rather than one "Manage billing" button. On the client, `startCheckout` answers three outcomes instead of two: told "left" for a rail that never leaves, a paywall's button silently does nothing.
  
  The client projection is now keyed by rail — `products[].skus.{stripe,lemonSqueezy,paddle}` — plus a `paddle` block carrying the three facts Paddle.js needs to initialize. A screen asks `skus[rail]`, which cannot fall out of date when a rail is added.
  
  **Signature verification is this rail's own, and the reason is two characters.** Paddle sends `Paddle-Signature: ts=…;h1=…` and signs `${ts}:${body}`; core's `signed-webhook` splits on `,` and joins with `.`. Neither is a parameter there, deliberately. The freshness window defaults to **300 seconds, not the 5 Paddle's SDKs use**: replay protection rests on `UNIQUE (rail, providerEventId)` over `evt_…`, which is absolute, and a five-second window converts ordinary clock skew into a dropped renewal. `paddle.webhookFreshnessSeconds` sets it.
  
  **Ownership travels with a proof, not just a stamp.** `Paddle.Checkout.open` accepts `customData` beside an `items[]` array with nothing but the publishable client token, so a browser can write `custom_data.pithy_user`. The rail honors a stamped reference only when an HMAC over `(environment, user)` — keyed with the notification destination's secret, and domain-separated from the body signature — verifies beside it. Unlike Lemon Squeezy this rail does implement `verify`: a submitted `txn_…` is a pointer, and the proven stamp is the authorization, which is what makes a `dev` purchase reach the database when its webhooks land at `staging`.
  
  A subscription writes two rows, as on Lemon Squeezy: a `role = 'state'` row keyed on `sub_…` carrying access, and a `role = 'charge'` row per `txn_…` carrying the money. A subscription's transaction is born `expired` — a closed, paid billing period — so it credits a `grants` clause and never outlives a cancellation. A one-off transaction is `active` and never expires.
  
  `pithy_payments_sync_cursors` is new, and it is the whole state the events sweep keeps: one opaque resume token per stream, no customer, no amount, no event body. The sweep walks `GET /events?order_by=id[ASC]` filtered to the event types the map acts on — the filter is in the query, because the account-wide stream carries `client_token.created` whose token Paddle does not redact — and projects each event through the same map a webhook uses, writing through the same webhook-events table so a swept event already delivered is a no-op. Its cursor advances only past events fully projected, and a cursor older than Paddle's 90-day retention reports a gap rather than restarting from the beginning. This is the repair `refresh` cannot make: a purchase with no local row is invisible to `refresh` forever.
  
  Three places the API disagreed with the design and the API won. There is no `data.mode` field distinguishing sandbox from live — Paddle Billing partitions by account, so `paddle.environment` decides it. `transactions.create` refuses **account-wide** until a default payment link is set in the dashboard, not only in hosted mode, so `pithy doctor` asks first. And the portal's links are 24-hour bearer tokens carrying subscription-update and transaction-create scopes, not the single-use links they were described as — never cached, never persisted, never logged.
  
  Paddle enforces `^[a-zA-Z0-9]{1,32}$` on a discount code where this package's `DiscountCode` is wider. The shared schema is unchanged — narrowing it would refuse codes the Stripe and Lemon Squeezy rails accept today — so the Paddle rail refuses what it cannot mint and names the two characters, because Paddle's own refusal is the string `"Invalid request."` with no field named.

- [`953ff0e`](https://github.com/pithy-sh/pithy/commit/953ff0e3939024c1c00beb95fcb900a9ac22497a) Thanks [@kingmesal](https://github.com/kingmesal)! - A secret's entry in `secrets.jsonc` is the payload its destination receives.
  
  Nothing wraps it, nothing unwraps it, and no secret is an exception. The file stated a `{ currentVersion, versions }` envelope for every secret, including `SECRETS_ENCRYPTION_KEYS` — whose binding is read before any envelope decoder exists, so the seeder took the envelope off again on the way out. One concept with two `currentVersion` fields, carrying no information, and reported as file corruption by two readers in a row.
  
  `SECRETS_ENCRYPTION_KEYS` is now stated as a bare `EncryptionConfig`. `bindingValue()` is gone, along with the `bootstrap` branch it existed to switch on: there is no asymmetry left. `devSecretPayload` is the one reading of an entry, and it answers every form anything downstream needs — the payload, the string a binding carries, the envelope a D1 row holds, the current value. The registry entry decides which shape a name takes, so a reader determines any secret's shape without a special case.
  
  **The reader shipped before the writer**, which is the one thing the earlier review of this was right about: the old wrapped shape still reads, so a project that has not upgraded is not broken by a newer reader. `pithy seed` — and so `pithy dev` and `pithy add` — restates a wrapped entry in place and says which one it moved. The binding a Worker receives is byte-identical across the upgrade; migrating is not a key rotation, and a key rotation here orphans every secret encrypted under the old one.
  
  `loadDevSecrets` takes the registry when a caller has one, and `pithy secrets edit` now resolves and passes it — an edit is judged against the payload each secret's destination takes, where before no reader of that file could judge a shape at all. Without a registry the file is still checked as JSONC, because the project whose config will not load is exactly when somebody reaches for that command.
  
  `defineSecretRegistry` refuses `bootstrap` beside `devValue`. Nothing may mint the value every other secret is read through.

- [`3609c2a`](https://github.com/pithy-sh/pithy/commit/3609c2a56e7388e1931dcb52be74390df38d6472) Thanks [@kingmesal](https://github.com/kingmesal)! - A global secret has one value in every environment, or provisioning stops.
  
  `mintDeclaredSecrets` dispatched `ensure` — write when absent, skip silently when present — once per environment. That is a per-environment answer to a cross-environment question, and it broke the property it was written for. A run that wrote staging and lost prod, re-run, minted a **second** value, found staging present, skipped it, and wrote the second value into prod. Two environments, two values, no error, and every link signed by one refused by the other. `global` exists so a link signed in staging verifies wherever the recipient's click lands; that is precisely what it stopped doing.
  
  The decision moves in front of the writes. `runWriteSecret` takes `probe` instead of `ensure` — a store read that writes nothing and answers `present` or `absent`, in the manager, because a `d1` value is sealed under a master key the CLI never holds. `SecretProbe` is the CLI seam for it, separate from `SecretDispatcher` because a read and a write are opposite contracts and folding one into the other is how a check becomes the write it was meant to gate. Every target is asked, then one decision is taken: all present, nothing happens; all absent, one value for a `global` secret and a fresh one per environment otherwise; **split, and the run fails**, naming the secret and both sides. Repairing a half-written signing key is a choice with consequences that differ by secret, so the tool does not make it.
  
  The writes are `create`, which raises on a name already there. Probing narrows the race between two concurrent runs; `create` closes it — the loser is refused at its first write instead of fanning its own value into the environments the winner has not reached. `ensure` is gone: a mode whose whole behavior is to be quiet had no safe caller.
  
  `mintSecretValue` is now called only for environments known to be empty. It used to run for every declared secret on every run, before absence could be known, so a nightly `pithy secrets provision` generated fresh 256-bit key material for already-provisioned secrets and deposited it, unused, in retained Workflow instance params. On a provisioned project nothing is generated at all.
  
  The write Workflow returns what it did. `pithy secrets provision` says `created in staging, prod` or `already in staging, prod` rather than the unfalsifiable `ready`, and the CLI decodes that output through Zod — an answer it cannot read stops the run, because "unreadable" defaulting to "absent" is the one wrong answer that mints over a live key.
  
  `pithy provision --env` and `--feature` still create no `d1` secret: they run before the managers are necessarily deployed, and only a manager can answer for one. They now say so. A run names the secrets it is leaving absent and the command that makes them, from the same predicate the creator uses, so a capability that declares an arbitrary secret tomorrow is named without anyone maintaining a list.

- [`cd5c150`](https://github.com/pithy-sh/pithy/commit/cd5c1504739fbf39513cd5b0dc469093007df903) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy secrets rotate` — a secret declared how it rotates, and now something rotates it
  
  [#322](https://github.com/pithy-sh/pithy/issues/322) landed the declaration: `rotation.kind` of `local`, `provider` or `manual`, per secret, crossing into `pithy.manifest.json` so any client can branch on it. Nothing acted on it. `pithy secrets` had `create`, `update`, `rm`, `ls`, `edit`, `provision` and `deprovision`, and a management client could not honestly draw a rotate control over a command that did not exist.
  
  ```
  pithy secrets rotate <NAME> --env <env> [--dry-run] [--json]
  ```
  
  **Built around the one failure it cannot undo: a provider roll succeeds and the store write fails.** The old credential is dead at the issuer, the new one exists only in the process that received it, and rolling again issues a third value and loses the second — so the retry meant to save it is what destroys it. The ordering is the design. Every refusal happens before anything is called; the value is produced exactly once; the store is retried three times against that same value and never reaches back for a fresh one.
  
  That state is reported as its own outcome, with the secret named and the environments still holding the retired credential named beside it, and it exits **3** — distinct from `1`, which means the previous value is still live and the command can simply be run again. It carries its own error code, `secrets/rotation_unrecorded`.
  
  **The value is discarded when the store will not take it, and the failure says so.** Printing it would leave a live production credential in shell scrollback, in the CI log, and in whatever recorded the session — permanently. The failure instead names the issuer, its documentation page, and the `pithy secrets update` that records a value rolled by hand, all composed from the declaration [#322](https://github.com/pithy-sh/pithy/issues/322) added. The rotation result has no field that could carry a value, so this is structural rather than a habit.
  
  - **`local`** re-mints from the same recipe that created the value. **`provider`** calls a rotator attached to the registry entry — the seam `rotation/valueRotator.ts` declared inert and this makes live. **`manual`** prints the console, the page, and the command that records the result, calls nothing, and never prints `Done.`
  - **`--dry-run`** resolves the declaration and stops. No account, no credentials, nothing rolled.
  - **No `--all`.** A fleet rotation wants more than one confirmation *and* an audit entry naming the operator, and a CLI audit records `system, actorResolutionFailed` when no Cloudflare token names one. The act most certain to be reviewed afterwards would be recorded as *somebody with the token*. `pithy secrets ls` and a shell loop force the operator to see the list first.
  - `SECRETS_ENCRYPTION_KEYS` is refused by name: it is the key every other secret is read through, and it rotates on its own axis inside the manager.
  - Rotations are audited as `secrets/rotated`, `critical` on the unrecorded state, carrying the name and the environments and nothing else.
  
  Driven end to end with the real binary against a local stand-in for the Cloudflare Workflows API, including the forced roll-succeeded-store-failed path — asserting the rotator rolled exactly once across three store attempts, and that no value it issued reaches either stream or any file the CLI writes.

- [`9cc7a04`](https://github.com/pithy-sh/pithy/commit/9cc7a04edaf54eb4620c30ef7091c25d150a492d) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy doctor`'s eleven probes each keep their own failure, and none of them can take the report.
  
  Eleven checks contribute to a doctor report. **Five could take the whole thing down** — a throw from the Cloudflare probe, the project-name check, the worker-name check, the environments check or the dev-login check propagated out of `buildDoctorReport`. **Six were caught into `null`**, which in this payload already means *the question does not arise here*, so a check that failed was filed as a check that did not apply. The inconsistency was the worse half: the file read as though the question had been considered.
  
  Every probe is guarded now, and every failure lands as a `state` **on the value**.
  
  - `projectName`, `workerNames`, `environments`, `origins`, `workflows` and `secretBindings` use the `could-not-check` member their own types already carried.
  - `CloudflareAccess` gains `probe_failed` — deliberately not `not_checked`, which is the caller having *said* not to look. A diagnostic that blames offline mode for a credentials file that will not parse has sent the reader to unset a variable that was never set.
  - `DevPreferencesCheck` gains `could-not-check`, which is not `absent` — that is the documented default and reads as "everything is as it should be".
  - `devSecrets`, `devSecretsFile`, `devVarsLocal` and `devVars` have no discriminant of their own, so their payloads sit behind one. Their finding fields are unreachable without narrowing, and a bag of empty lists can no longer be read as an all-clear.
  
  **`null` still means the question does not arise**, and that is what keeps the two apart: a project composing no `secrets` has no dev-secrets question; a project whose registry would not load has one nobody answered. A probe's own `null` is preserved rather than wrapped.
  
  **The guards are `try`/`catch`, not `.catch()`, and that is not style.** Every probe is an injectable seam, and a seam that throws *before* returning a promise is not a rejected promise — `.catch()` never sees it, and the report dies exactly as it did before the guard was written.
  
  No new state fails the exit. A check that did not run established nothing, which is the standard this report already holds `unconfigured`, `not_checked` and `could-not-check` to. Every one of them keeps the report verbose, on the rule `Alias: unknown` follows: "I could not check" is information.
  
  **Nothing from a throw travels.** Every guard takes no binding. These probes read config files, `.dev.vars` and Cloudflare credentials, so what they throw names paths, account ids and sometimes a value.

- [`a29e28b`](https://github.com/pithy-sh/pithy/commit/a29e28b3f602f7168a992a7e0e016da8cc753abc) Thanks [@kingmesal](https://github.com/kingmesal)! - A database whose ledger will not read costs its own entry, not the project's.
  
  `readProjectLedger` fanned out over every database an environment declares and summed what it found. One unreachable D1 — a revoked token, a database deleted out from under a `wrangler.jsonc` — threw out of that loop, and the whole comparison was lost: every other database's pending count and every undeclared migration it had already found went with it. `pithy doctor`'s migrations line, `pithy upgrade`'s plan, and `pithy deploy`'s schema-is-behind warning all read that one call.
  
  Each database is read under its own guard now, and a database that will not answer is **named** rather than absorbed into a smaller sum.
  
  Guarding the loop was only half of it. A sum over four databases out of five is not the same number as a sum over five, and `{ pending, undeclared }` had no way to say so — so `pending: 0` about a project whose D1 was unreachable read exactly like a project that was level. `ProjectLedger` is a three-state value now: `read` carries the counts flat, `partial` nests them under `counted` beside the databases it could not include, and `unavailable` carries no number at all. The states share no field, so `ledger.pending` does not compile without narrowing and a short sum cannot be read as a whole one.
  
  Enumerating the databases stays load-bearing and still throws. `contextFor`, `scopedGroups` and `driverFor` decide *what* the aggregate is over, so their failure is not one contributor missing — it is there being nothing to aggregate.
  
  **Nothing from the failure travels.** The guard takes no binding, and an unreadable database is recorded as its name and its binding — the two facts an operator can act on. What a D1 read throws names an id, a token, or a query.
  
  `pithy upgrade --json`'s per-Worker plan replaces `pendingMigrations` with `ledger`; `pithy doctor` prints which databases went unread and says that every number beside them excludes those.

- [`4c4a992`](https://github.com/pithy-sh/pithy/commit/4c4a9923a5326bdd0fdc0bc889cf4d0c23486e5a) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker that could not be checked stops erasing every other Worker's health.
  
  `buildProjectHealth` built one reconcile plan per Worker in a bare loop. A plan reads that Worker's own `pithy.config.ts` and `wrangler.jsonc` and, through the ledger, its databases — so any of it can fail for reasons belonging to one Worker. The throw propagated, and `pithy doctor` lost every *other* Worker's config, bindings, migrations, entitlement and prerequisite lines. That is the command whose whole job is saying which part of a project is broken.
  
  **The asymmetry is the point.** This function's manifest half was degraded per package under [#184](https://github.com/pithy-sh/pithy/issues/184) and its per-Worker half never was. The fix was agreed in this file; it had been applied to one loop and not the other.
  
  `WorkerHealth` is a two-state value now. The five checks live behind `checked`, and `unavailable` carries nothing but the Worker's name — no `ok`, no empty drift lists, no `0 pending` to mistake for a clean bill. The state rides on the value, so an unchecked Worker cannot be rendered as a checked one.
  
  It still fails the exit, on the standard [#184](https://github.com/pithy-sh/pithy/issues/184) set: a check that did not run established nothing, and calling a project healthy around a hole is the under-report both exist to prevent. That is also what the behavior already was — the throw reached `pithy doctor`'s catch and drove a non-zero exit — so the CI gate does not weaken, it only stops taking the rest of the report with it.
  
  The manifest scan is deliberately not guarded here. It is read once at the project and every plan is built from it, so it is the loop's input rather than one of its contributors.
  
  **Nothing from the throw travels.** The guard takes no binding. The Worker's name is the actionable fact, and `pithy doctor` already prints it.

- [`7b0cd47`](https://github.com/pithy-sh/pithy/commit/7b0cd4726c753fa2c92ba2563a0982593a07862c) Thanks [@kingmesal](https://github.com/kingmesal)! - A reconcile plan keeps its four other answers when one contributor throws.
  
  `buildReconcilePlan` gathers five contributions per Worker — the capability manifests, the config source, the wrangler stanzas, the migration ledger, and the entitlement scan. Three of them had degraded per contributor since they were written. Two had not: the ledger read and the entitlement scan both threw straight out of the plan, so an unreachable D1 or a source tree that would not walk cost `pithy doctor` and `pithy upgrade` the whole report for that Worker — including every capability's binding and config drift, which was already in hand.
  
  Both are guarded now, and neither is load-bearing: a plan is a report, and a report is what an adopter reads to find out why something is wrong.
  
  **Each failure is a state on the value, not an empty list.** `ledger` gains `unavailable`, which carries no count for a caller to render as `0 pending`. `entitlementGap` becomes `entitlements`, a two-state value whose file list lives behind `read` — because an empty array said "no gap" and "no scan" in the same two characters, and only one of those is good news. `pithy doctor` prints the difference; a check that did not run no longer reads as a check that passed.
  
  **Nothing from either throw travels.** Both guards take no binding. `readLedger` reaches a customer's D1 and the entitlement scan walks their source tree, so both throw with ids, queries and absolute paths in them — and this plan is what `pithy upgrade --json` prints.
  
  `pithy upgrade --json`'s per-Worker plan replaces `entitlementGap` with `entitlements`.

- [`d98af1b`](https://github.com/pithy-sh/pithy/commit/d98af1bcada805907e7dffe8b1865ac5c1410fbe) Thanks [@kingmesal](https://github.com/kingmesal)! - A feature teardown that failed partway says what it destroyed.
  
  `deprovisionFeature` deletes real Cloudflare infrastructure one resource at a time, with no transaction across them, and the list of what went is the whole product of `pithy feature destroy`. A throw from the fourth delete took the record of the first three with it: the databases were gone and nothing anywhere said so, on a command that runs headlessly in CI.
  
  The report is carried on the failure now, through `partialWriteReport` — the mechanism [#324](https://github.com/pithy-sh/pithy/issues/324) built for exactly this and which lives next door. `deletedBeforeFailure(error)` reads back every resource deleted, by `kind`, `name` and `id`. `destroyFeature` moves it onto its own report and `pithy feature destroy` prints it before rethrowing, with `"interrupted": true` under `--json`.
  
  **The manifest is now removed only on a clean pass.** It is the record of what is left to delete, and a teardown that failed partway is precisely when a re-run needs it. The local half — freeing the port block, pruning the worktree — deliberately does not run either: the worktree is where the re-run happens from.
  
  **Nothing from the throw travels.** The three recorded facts are the ones an operator finishes the teardown by hand with.

- [`e1f23ba`](https://github.com/pithy-sh/pithy/commit/e1f23ba86eb318690528a284a78d162a26ca95ce) Thanks [@kingmesal](https://github.com/kingmesal)! - A migration run that dies partway says which databases it already moved.
  
  `runGroups` is `pithy migrate`'s write half — the one loop every entry point that changes a schema comes through, in the file whose *read* half [#371](https://github.com/pithy-sh/pithy/issues/371) fixed. It visited one database at a time with no record surviving a failure: the third database's pass threw, the first two were already ahead of it, and the per-Worker report that would have named them died with the throw. That record is the thing you need most when a run dies mid-fan-out.
  
  The run still stops at the first failure and still throws — a pass that failed for a reason belonging to the whole run should not carry on writing to the databases behind it. What changed is that the report rides out on the failure, through the same `partialWriteReport` channel `mintDeclaredSecrets` carries its minted secrets on ([#324](https://github.com/pithy-sh/pithy/issues/324)). `migratedBeforeFailure(error)` reads back three things that share no entry: `migrated`, the per-Worker rows for every database whose pass completed; `failed`, the one it died on; and `unreached`, every database it never opened. An empty `unreached` means the failure was on the last database, never "nothing was scanned".
  
  `pithy migrate` prints that to stdout before rethrowing, so the failure line on stderr, the exit code, and the report agree — `--json` carries `"interrupted": true` beside `failed` and `unreached`.
  
  `scopedGroups`, `claimGroups` and `assertLedgerDeclared` stay unguarded. They decide what the run is over and whether it may write at all; `claimGroups` in particular is the choke point that refuses another project's database, and a guard around it would be a guard around the refusal.
  
  **Nothing from the throw travels.** The guard takes no binding, and a database is recorded as its name and its binding — what a migration throws names a statement, a table, or an id.

- [`f5aac23`](https://github.com/pithy-sh/pithy/commit/f5aac2348386df0135f99c7c5d1c4cde68e29ddc) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker that could not be reconciled stops erasing every other Worker's upgrade.
  
  `runUpgrade` fanned out over `apps/*` building and applying one plan per Worker, in a bare loop. A plan reads that Worker's own `pithy.config.ts` and `wrangler.jsonc` and, through the ledger, its databases; an apply **writes** those files and, with `--migrate`, runs that Worker's migrations. Any of it can fail for reasons belonging to one Worker, and the throw propagated — so a five-Worker project lost four Workers' reports to the fifth's broken config, *after* some of those Workers' files had already been rewritten. Infrastructure changed, record gone.
  
  This is `buildProjectHealth`'s defect at its twin, and worse for that reason. [#371](https://github.com/pithy-sh/pithy/issues/371) fixed the one and not the other.
  
  `UpgradeWorkerResult` is a three-state value now. `reconciled` carries the plan and what applying it changed. **`unplanned` carries the Worker's name and nothing else** — nothing was read about it and nothing was written for it, so there is no plan to mistake for an empty one. **`unapplied` carries the plan and no applied record**, because that Worker's files *have* been opened: its `wrangler.jsonc` may hold part of the plan and under `--migrate` its schema may have moved, and telling an operator to re-run against it as though it were untouched is the report this state exists to refuse.
  
  Either failure still **exits 1**, on `pithy doctor`'s standard: a Worker that was not reconciled established nothing, and exiting 0 around it would be a weaker gate than the throw it replaces. Every *other* Worker now reports in full.
  
  Resolving the Worker set stays unguarded on purpose. It decides *what* the run is over — the loop's input, not one of its contributors — so a `pithy.config.ts` that will not import still fails the whole run.
  
  **Nothing from the throw travels.** Both guards take no binding. `pithy upgrade --json`'s `workers[]` entries lead with `state`.

- [#408](https://github.com/pithy-sh/pithy/pull/408) [`abf5e6f`](https://github.com/pithy-sh/pithy/commit/abf5e6f26c825b49ed9e6bd5e2196c463b63bd53) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy --help` groups its commands: Project, Develop, Operate, Capabilities, Toolchain.
  
  The root screen listed every command in declaration order under one heading, behind a `USAGE` line that alternated all of them before a single description appeared — a line already wider than a terminal, and one that grew with every capability that landed. Nothing on it said `email`, `media` and `turnstile` are the same kind of thing and `deploy` is not. The `USAGE` line is now `pithy <command> [OPTIONS]`, because the alternation was never information.
  
  **The grouping is display only.** `pithy email provision` is still `pithy email provision`. Putting the group in the command path would rename nine commands, add a segment to every doc page and every agent's call, and buy a screen what a blank line already buys it.
  
  **The group is declared on the command, so it cannot be forgotten.** The obvious spelling — a table of names per group — is a second list of the command set, and the drift has a bad direction: a command added to the tree and missing from the table would not fail, it would *vanish* from the one screen whose job is to say what the CLI can do. So `main.ts` holds one record with `group` as a required field typed to the five names, and `subCommands` is projected from it. An omitted group is `TS2741` and a misspelled one is `TS2820`. There is no catch-all group and no gate, because there is no state to catch.
  
  **Only the root screen moved.** `pithy add --help`, every group screen, and the screen after an unrecognised name one level down are still citty's `renderUsage`, byte for byte. The root screen keeps citty's shapes on purpose — the same right-aligned name column, the same four-space gutter, the same closing pointer — because the two sit one keystroke apart and a root screen that repainted itself would read as a different program.
  
  `pithy nonsense` prints the grouped screen too. citty reaches its own `showUsage` for an unresolved name with no parent, so the override is handed to `runMain` as well as to the usage walk; wired one way only, the CLI would ship two root screens that drift, and the second reachable only by making a mistake.
  
  Group headings are bold basic-16 magenta through `terminal/style.ts`, which is what makes piped help plain and `FORCE_COLOR` help colored — the seam every other colored character already flows through. Not saffron: a heading carries structure, and saffron carries meaning. `docs/CLI.md` §4.3 now states which screen is whose, and names the one divergence it leaves standing — with `CI` set on a terminal Pithy calls color-capable, the root screen carries color and citty's screens do not, because closing that would mean deleting `CI` from the environment of every process the CLI spawns.

- [#417](https://github.com/pithy-sh/pithy/pull/417) [`36a66e7`](https://github.com/pithy-sh/pithy/commit/36a66e70630552c86722c71e62783a42cc094f27) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy dev` runs every Worker your project composes, and mail sent from localhost is delivered for real.
  
  Signing in with a magic link against `pithy dev` wrote a row, called `sender.create(...)` on a Workflow binding naming a Worker that was not running, swallowed the throw on purpose, and left the job `pending` forever while the screen said "Check your inbox." The safety net that justifies the swallow is a cron on the same absent Worker. A developer's first conclusion is that their Cloudflare Email Service setup is wrong, and they go and check it, because the product told them the mail was sent.
  
  **It was never an email problem.** Nine capabilities ship a committed host-Worker template — email, media, payments, storage, support, testers, vector, secrets and leaderboard — and `discoverWorkers` enumerates `apps/*` and only `apps/*`. No capability host had ever run under `pithy dev`. Email is simply the one with a symptom a person notices, because a magic link is the first thing anyone tries.
  
  **A host Worker is now an ordinary member of the dev set:** a pinned port, a label and color in the terminal and `logs/dev.log`, an entry in `.dev-state.json`, reaped with everything else. One `wrangler dev` per Worker — the process model did not change.
  
  **Pithy wires the dispatch; wrangler does not.** `<STEM>_PORT` and `<STEM>_ORIGIN` were already how a Pithy Worker reaches a sibling, so a Workflow dispatch travels that wire in three shared pieces in `@pithy-sh/core/src/workflow/`: a dispatch route a host mounts, which starts an instance against its own same-script binding and is **refused outside `dev`**; a loopback dispatcher satisfying the one-method seam by posting to `<STEM>_ORIGIN`; and a host env contract. Deployed environments keep the cross-script binding untouched.
  
  **A host states what it is missing, at boot.** `EmailWorkerEnv` is fourteen fields and nothing validated any of them: a missing `BASE_URL` became a link to `undefined/…`, an unparseable `EMAIL_THEME` threw inside a render step, a `SCHEDULER_BATCH_SIZE` somebody typed as `"fifty"` became `NaN` and the scheduler claimed nothing, quietly, forever. Every one of those was discovered as a mail that did not arrive. Now it is a Zod object with a `.describe()` per field, validated at startup, logging each missing value beside the binding, var, command or config key that provides it.
  
  **`enqueue` stopped reporting a send it knows cannot happen.** A structurally absent dispatcher is a configuration fact known at compose time, not a transient error, so the row is born `undispatched` and the result says so. A dispatcher that is present and throws keeps exactly its old behavior — the safety net is real then. `undispatched` is not a dead end: the scheduler claims those rows beside `pending` under the same grace window, because a tick running at all is the host existing.
  
  **`dev` sends for real by default** — `"remote": true` on the host's `send_email` binding, the same pipeline and DKIM as `prod`. When there is no usable Cloudflare login or the sending domain is not onboarded, that is said before somebody is waiting on an inbox, and the session falls back to the local simulator with one line in the banner rather than dying or going quiet. The simulator is also reachable deliberately, which is what CI and a plane want.
  
  The feature port block widened from 10 to 20, pinned against the host count, because eight hosts plus a two-Worker scaffold filled a block of 10 exactly and a third Worker threw.

- [#417](https://github.com/pithy-sh/pithy/pull/417) [`36a66e7`](https://github.com/pithy-sh/pithy/commit/36a66e70630552c86722c71e62783a42cc094f27) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy doctor` checks that your capabilities' settings work, not only that they are wired.
  
  Config drift, required bindings, the migration ledger, project name, worker name, environments, dev vars, secret bindings — every check `doctor` had was a question about presence. None was a question about the value. So a project could be entirely green while `fromAddress` named a domain nobody onboarded, the link-signing key was never created, `BASE_URL` was staging's URL in production's config, `EMAIL_THEME` did not parse, or the suppression database did not exist. The option key was there, the binding was declared, the migrations were level, and no mail arrived.
  
  A capability now declares a settings check on its `Capability` object, beside `health`. **Discovery keys on the capability instance and never on `pithy.manifest.json`** — `@pithy-sh/matchmaking` and `@pithy-sh/rating` are published capability packages that ship no manifest, and a manifest-keyed rule silently skips both. That is the same trap the version stamper documents, and it is not walked into twice.
  
  **One schema, two readers.** The local tier validates through the same Zod object the capability's host Worker validates at boot: the Worker refuses to serve without it, `doctor` reports it before anything is deployed, and neither can drift from what the code actually requires — which is the failure a hand-written doctor check has every time.
  
  **Two tiers, and three outcomes.** Local is pure and offline and always runs. Account costs a Cloudflare call. Both are faults: a local finding makes the project unhealthy and `doctor` exits non-zero, and an account finding does the same *when the account was reached*. When it cannot be reached, the account tier is reported as **skipped** — never as passed, and never as the account's fault when the failure was local. A check that never ran keeps the report verbose rather than letting silence read as a pass.
  
  Every finding renders as a problem line and an action line naming the `pithy` command, config key or one-time account action that resolves it, and every finding and every skip appears in `--json`. The check never writes anything.
  
  `@pithy-sh/email` declares the first one. A `Local delivery:` block joins it, backed by the same `deliveryPreflight` call `pithy dev` decides with, so the two commands cannot disagree about whether mail will go out. It never gates the exit — running the simulator is a choice — and it prints even in the terse report, because silence there reads as "of course it sends".
  
  `secretBindings` and `devVars` are untouched. The account tier is simply where "does the store entry exist" is finally asked, which `secretBindings` deliberately refuses to.

- [`4ef5951`](https://github.com/pithy-sh/pithy/commit/4ef595178dddfc38e128f16c560cb9aa7769f1ae) Thanks [@kingmesal](https://github.com/kingmesal)! - A Durable Object class the config names is exported by the entry, so the project deploys.
  
  `pithy add multiplayer` wrote both halves of the wrangler config for a Durable Object — the `durable_objects.bindings` entry naming a `class_name`, and the `new_sqlite_classes` migration tag registering that class against the script — and neither half says where the class *is*. wrangler resolves `class_name` against the entry's module `main` names and refuses the deploy when nothing there exports it:
  
  ```
  Your Worker depends on the following Durable Objects, which are not exported in your entrypoint file:
  MultiplayerSession.
  ```
  
  The scaffolded entry is `export default createEntrypoint(config);` and nothing else, and `createEntrypoint` returns a value — a value cannot add a named export to the module holding it. So the last line was left to a human whose only prompt was a sentence of manifest prose. `pithy add multiplayer` and `pithy add matchmaking` produced projects that did not deploy, three classes between them, and the failure arrived at `wrangler deploy` rather than at the command that caused it.
  
  **The module is now the capability's to state.** `BindingSpec` gains `classModule` beside `className`, required for a `durable_object` binding and refused as a bare word — it is written into generated TypeScript, so it is validated as a module specifier rather than trusted as a JSON string. Every writer that touches a binding now writes the matching export: `add`, `remove`, `upgrade` and `--eject`. `pithy upgrade` had the identical defect and is fixed with the rest of them; a capability added by one command and reconciled by another cannot have two answers.
  
  **Reported, too, and not only written.** `pithy upgrade`'s plan carries `missingEntryExports` per capability and `pithy doctor` fails on it under `bindings` — a Durable Object is one binding written in two files, and a check that read only the `wrangler.jsonc` half called a project healthy that `wrangler deploy` refuses. That is the same defect one level up, so the plan reports what the apply writes.
  
  **The gate derives the rule instead of listing the classes.** For every manifest the repository ships, it takes the classes the real writer put in `durable_objects.bindings` and the exports the real scaffolder wrote into the entry — parsed with oxc, honoring `exportKind` so a type-only export does not count — and requires the second to cover the first. Neither side is enumerated, so a fourth class added tomorrow is covered by a test nobody has to remember to update. Watched failing against all three classes before any writer existed, and again with a `classModule` pointed at a module that does not exist.

- [`1bdf2c8`](https://github.com/pithy-sh/pithy/commit/1bdf2c894ecd16abc44e4d086d497fc221d10f59) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy dev` names the worker that started and never became ready.
  
  `wrangler dev` does not exit when a build fails. It prints the error and keeps running. So the child stayed alive, never matched its ready signal, and every mechanism `pithy dev` had was watching for the wrong thing: the banner waited for a set that would never complete, and the exit handler tears a session down when a child *dies*. This one does not die. The error was real and it was in the scrollback, above forty lines of other workers' startup, and then the session carried on looking healthy.
  
  That is how [#426](https://github.com/pithy-sh/pithy/issues/426) reached an adopter. Three capability workers had been failing to build, the support classification Workflow was not running, and what eventually surfaced it was a person reading a warning above an error in a log.
  
  Each worker now gets a deadline, and missing it prints who has not arrived, by name:
  
  ```
  Still waiting on: support.
  ```
  
  **Still waiting, not failed** — the orchestrator does not know which it is, and a worker this line names may be one bundle away from the banner. The deadline is ninety seconds, longer than any healthy cold start measured here, because a line that cries wolf teaches you to scroll past the one line that was ever going to reach you. It repeats every thirty seconds while the set is non-empty, because a single line at the deadline scrolls away exactly like the error did. `docs/commands/dev.md` states both numbers and a test pins the prose to the constants.
  
  **The line names the mechanism, never a cause.** A build error is what prompted this and is not the only thing it catches — a startup that hangs, a port that never binds, a binding that never resolves, and a `dev.command` worker where wrangler is not in the picture at all. What all of them share is the property that made the session look healthy: the child is alive, so nothing else in the run was ever going to mention it. The line says that, and points at the worker's own output for the reason, which is the only place the reason exists. It also says to restart, because a `wrangler dev` whose first build fails does not rebuild when you fix the file — measured against wrangler 4.123 — so editing and waiting is the one thing that cannot work.
  
  Under `--json` the report is a record rather than the sentence, so an agent driving `pithy dev --json` gets a machine-readable signal instead of a session that silently never emits its ready line.
  
  **And `pithy dev --json` now writes JSON to stdout and everything else to stderr.** Every line a person is told — the `Starting …` line, the delivery verdict, and the workers' own output, which is the bulk of the stream and every line wrangler and Vite print — used to share the descriptor with the machine-readable one, so `pithy dev --json | jq` choked on the first thing wrangler said. The rule is now one a consumer can apply: every line on stdout is one object. Both halves still reach the terminal, and `logs/dev.log` carries the lot in either mode.
  
  The deadline is measured from the moment the last worker is spawned, and the page says so. It used to say *after startup*, which charged a cold project's port verification, secrets and `.dev.vars` to a worker's budget — tens of seconds of a number an adopter reads to know when to expect the report.

- [`6b739f8`](https://github.com/pithy-sh/pithy/commit/6b739f877fb9155dc6cb9569228acc1cb7698439) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy doctor` lists the dev-port registry, not just its address.
  
  The `Ports:` line printed a path in `~/.config` and stopped there, so "why is this project on 8847" had no answer short of `cat`. It now prints what is in the file: this checkout's blocks first and unqualified, then every other checkout on the machine, each named by the path that holds it.
  
  Ranges, never block indices. A block's ports are `base + index × size`, so the index is the whole answer only while every entry is the same width — and a registry written before the width changed keeps its old entries verbatim. `8807–8826` is legible across both, and it is the form the question arrives in: the port you are looking at is the one `pithy dev` just refused to bind.
  
  `← not on disk` is the one line here anybody can act on. Pruning cannot tell a deleted checkout from a moved one, so a renamed repository has its blocks freed by the next allocation any project makes, and nothing anywhere reported that it happened. This row is taken before the sweep.
  
  Which blocks are yours is `registryRootFor`, the one function `pithy dev` allocates under — `git rev-parse` first, the project's own canonical path where there is no repository. Two derivations of that key is a report that calls your own block somebody else's, which is what a machine with no `git` used to get.
  
  Nothing new is recorded to support any of it — the registry was already `root → branch → block`. Nothing here can fail the exit either: every line reports a location, and a stale root is information, not drift. `--json` carries the whole registry, absolute paths, on `portsRegistry.entries`.

- [`1071ace`](https://github.com/pithy-sh/pithy/commit/1071aceaad8a9d9e4acc9ac8b14c239cdc6ffe31) Thanks [@kingmesal](https://github.com/kingmesal)! - Pithy speaks Spanish. Compose `i18n`, and every screen, error and email answers in the reader's language.
  
  **The seam is in `@pithy-sh/core`, and it is always there.** `c.var.t` is on every request whether or not you compose anything — a translator over the English each composed capability contributed through the new `Capability.messages` — so a capability writes `c.var.t.t("auth/invalid_token")` with no null check and no config, exactly like `c.var.log`. `@pithy-sh/i18n` replaces it with one that negotiated the reader's locale and merged the catalogs behind it. **A project that never composes it is byte-identical to one from before this landed**: same strings, same bytes, no negotiation. That property is what the whole design is arranged around, and it is why `Translator` lives in core while the capability stays optional — your own module can type against the seam whether or not you ever opt in.
  
  **Two locales, and only one of them falls back.** `catalogLocale` is the locale whose words answered, and it falls back: an `es-AR` reader reads `es`, because `es` is what somebody wrote. `formattingLocale` is what goes to `Intl`, and it does not: that reader gets `es-AR`, which `Intl` supports natively whether or not a translator ever did. So Buenos Aires gets Spanish sentences and Argentine dates, from one translator, with nobody writing an `es-AR` catalog. Collapsing the two is the bug the pair exists to prevent.
  
  **A catalog key is `<domain>/<path>`, and a capability may only write under its own name.** That is the `pithy_<capability>_<table>` rule and the `auth/invalid_token` rule for the third time, enforced by `composeMessages` for the same reason: the domain segment is what makes two capabilities' contributions incapable of colliding, so merge order stops being something anyone reasons about. It binds the adopter's own `app` capability identically — `board/nav.settings` is theirs, `auth/sign_in.title` is not. **Overriding** a kit key is always allowed and is one entry; **declaring** a new key under a kit domain is refused. Lookup is per key across the layers, never per catalog, which is what makes an override a merge rather than a fork.
  
  **The server never localizes an error, and that is a deliberate refusal rather than a gap.** `ErrorPayload.message` stays English permanently: it is simultaneously the operator's diagnostic in the log line and the audit row, and the fallback for every client that cannot do better, so translating it would lose the first to gain the second. The payload gains one optional `params` beside `message`, and a translating client renders `t.maybe(payload.code, payload.params) ?? payload.message`. **For an error the key is the code** — `auth/invalid_token` is a catalog key and an error code and the same string — so there is no second identifier to keep in sync and `KitErrorCode` is the exact checklist a locale has to cover. The schema edit is one line into `publicFields`, which is spread into all 120 kit members; `params` is optional and absent, so a body a client already receives is unchanged byte for byte, and `clientError`'s arity does not move.
  
  **A person's locale lives in exactly one place: `pithy_auth_users.locale`.** It is the one kit field on the user table declared `input: true` — a reader's own preference is the opposite of a device id, and refusing client input would leave an admin route as the only way to store one. What makes that safe is the validator, not the type: Better Auth runs the same `Locale` schema on the write that guards every read, so a caller cannot poison a row every listing then parses. It is nullable, and **null is not `en`** — it means nobody chose, which is what makes the server fall through to `Accept-Language`. Do not add a second home for it in a preferences table: display formatting is one fact and language is another, and two homes is a magic-link email in the wrong language with nothing failing to say so.
  
  **An email is rendered twice, so the locale rides on the row.** The subject renders at enqueue, inside a request that knows the reader; the body renders at send, inside a Workflow with no request on it at all. `pithy_email_jobs.locale` is what makes those two agree, and what lets an operator reading a send log see why a subject read the way it did. The seven templates whose words the kit writes are translated with it. The five whose words arrive as payload are not — their **shell** follows the job's locale and their copy is yours, so a notice at `es` reads its severity in Spanish and its summary in whatever the caller wrote. That is the right behavior and it is a surprise unless stated, so `docs/I18N.md` states both halves and says what to do about it.
  
  **The screens keep the only catalog that survives being copied.** Every seeded screen renders through `t.t(key)` now, and the English those keys resolve to sits in a `satisfies MessageCatalog` block inside the same file — because the file is yours from the moment it is written, and the English cannot live in a package you might never install. The translations are the other half and are **never copied into your tree**: they ship inside `@pithy-sh/i18n`, so a typo fix or a new language reaches you as an upgrade rather than as a merge. With a provider mounted the baked catalog goes **last** — your catalog, then the kit's translation, then the file's own English — and `useTranslator` never throws for want of one.
  
  **Coverage is a `pithy doctor` check, not a `pithy i18n` command.** For every locale you serve, every key reachable in the default locale must be reachable in that one too; a gap names the locale and the missing keys and already fails `doctor`'s exit code. That is the whole of what the command would have been, at none of its cost — no new page in `docs/commands/`, no row in the five exact-count and byte-pinned CLI gates a new command moves. There is no account tier: nothing about language is a question for the Cloudflare API.
  
  **Four gates, because every one of these properties is only true as a set.** `ci/catalogCoverage.test.ts` is repo-wide and derives the English side from the three places a kit sentence actually lives — the templates' baked blocks, `EMAIL_MESSAGES.en`, and `KitErrorPayload.options` — then compares it against `KIT_CATALOGS` in both directions, because a Spanish key no English key answers is a typo that is invisible forever. `ci/errorArgs.test.ts` exists because `params` landed in seventeen of eighteen throw-sugar arg types and the one that was missed compiled, linted and tested green. `ui-react/src/templateCopy.test.ts` sweeps the templates for prose outside a catalog, as a text sweep rather than a GritQL rule, because `JsxText()` never sees an `aria-label` and the sign-in screen's provider buttons carry their copy there. And `plugins/no-z-config.grit` bans Zod's global error map outright: a Worker isolate outlives the request, so a locale written there renders the next request's validation failure in the last request's language.
  
  **What stays English is a decision, and it is written down.** Operator surfaces — CLI output, `renderTerminal`, `--json` lines, logs, audit rows — are English permanently, so they stay greppable and keep matching the docs; `action` is the operator's field and names commands and bindings, which do not translate. **Zod's field-level `issues[]` also stay English in v1**, and that limit is stated in `docs/I18N.md` rather than left to be discovered: Zod 4.4.3 has exactly the right primitive in its per-parse error map, but `@hono/zod-validator@0.9.0` calls `safeParseAsync(value)` with no third argument and its `validationFunction` hatch receives `(schema, value)` and never the `Context`, so reaching it needs `AsyncLocalStorage` and is out of scope.
  
  **The Spanish is 242 messages and it says so about itself.** 120 error codes, 71 screen strings, 51 email strings, and every file in the locale directory carries `// LOCALE es — an unreviewed first pass. Not American English by design.` in its head. Two facts in one line, both load-bearing: the American-English census reads the tag rather than a path list, so it still reads a file declaring `en`, and a first pass that claims to be finished costs more than one that says what it is. The exact spelling is published in `docs/I18N.md` so an adopter's own prose census can teach it ours instead of inventing a second one.
  
  **`pithy_auth_users` gains its `locale` column by amendment, not by a second migration.** `auth_0001_init` is amended in place under CONTRIBUTING.md's pre-publish rule — every package is `0.0.0`, nothing is published, and no database anywhere holds a row a `0002` would have to carry across. `0001_init` *is* the schema. The day a version is cut this inverts, and the column becomes history that a migration adds rather than one the baseline declares.
  
  **One declaration of the kit's Better Auth columns, because two of them were already wrong.** `makeAuth`'s live options and the schema baseline `pluginSchemaDelta` subtracts each adopter plugin from were both written out by hand, each with a comment saying it must match the other and a test claiming to hold them together — a test that compared the baseline against the `User` schema and never imported `makeAuth` at all. There is one `KIT_USER_FIELDS` / `KIT_SESSION_FIELDS` now, imported by both, and nothing left to disagree with. Leaving a kit column out of that baseline is not cosmetic: `pluginSchemaDelta` reports it as something an adopter's plugin brought, and an adopter plugin also declaring a user `locale` then emits `ALTER TABLE … ADD COLUMN locale` against a table that already has one — a duplicate-column failure part-way through a migration D1 cannot roll back, because it has no transactional DDL.
  
  **Every other package here gains one optional `params` field on its throw sugar and nothing else**, which is why they take a patch: no behavior moves for anyone who does not pass it, and passing it changes only what a translating client can render.
  
  **Two additions to core's seams are worth knowing about even if you never compose `i18n`.** `Translator.maybe(key, params?)` answers `null` on a miss where `t()` answers the key, which is what makes `t.maybe(payload.code, payload.params) ?? payload.message` fall back at all — written against `t` it never does, because `??` sees a string and takes it. And `AuthContext` gains `locale`, published from the user row the session lookup already loaded, so a reader's stored language outranks their device's `Accept-Language` at no extra query.

- [#76](https://github.com/pithy-sh/pithy/pull/76) [`dd224b1`](https://github.com/pithy-sh/pithy/commit/dd224b1aeffcb0bc9b0c105015acc5b460817d94) Thanks [@kingmesal](https://github.com/kingmesal)! - New package: `@pithy-sh/storage` — general file storage in your own R2 bucket, with an owner, a quota, and a link you can take back. Uploads never proxy through the Worker: the client PUTs straight to a presigned URL, and anything past 100 MiB becomes resumable parts, so a 40 GiB file costs one request and not one byte of transfer. Downloads deliberately do stream through it, because a presigned GET is bearer-equivalent the moment it leaves your process — it cannot be re-authorized per request, cannot be revoked, and cannot carry a `Content-Disposition` you chose. So `GET /storage/:id` is a real request with `Range`, `If-None-Match`, `ETag` and 206/304/416 handled properly, and `GET /storage/:id/url` is the throughput escape hatch for callers who would rather have the bandwidth than the control. Those bytes are a user's and that origin is yours, so the serve path treats every object as hostile: `nosniff` and `default-src 'none'; sandbox` on every response, an active type (HTML, SVG, anything `+xml`, script) forced to `application/octet-stream` and `attachment` whatever was stored, and a `Content-Disposition` the server derives rather than replays. A declared `contentType` is a hint either way — a presigned PUT cannot sign one, so completion reads the type back from R2 and records that instead. Keys are server-derived `obj/<uuid>` and never appear in a response; the client supplies a logical path, and that path is what gets stored, indexed, and listed by prefix — so there is no traversal, no collision, and no contention on R2's one-write-per-second-per-key limit. A share link is a row rather than a signature, which is the only way "take it back" can exist; a withdrawn link answers `storage/share_revoked` and one that aged out answers `storage/share_expired`, because one is worth asking about and the other is worth re-requesting. Quotas count uploads still in flight, since a check that only counted completed ones would let ten concurrent 1 GiB uploads all pass a 1 GiB limit. A daily Workflow reconciles both directions of divergence between the bucket and the table — rows holding a reservation for bytes that never arrived, and bytes nobody is billed for — and it is a dispatch target as well as a cron, because a sweep you cannot run on demand cannot be tested in staging. The `ObjectStore` seam it is built on imports no D1, no route, and no storage config, so a second capability points it at its own bucket under its own credential name and inherits none of storage's tables or key policy. `@pithy-sh/media` is that second capability, today: its presigned uploads and downloads run through this seam against `MEDIA_BUCKET` under `media-r2-credentials`, so media builds no R2 client and never handles an R2 key pair — its reads and deletes stay on the bucket binding, where a credential would buy nothing. That split moves the R2 pair out of `media-storage-credentials`, which now carries only the Images and Stream token, and into a new per-environment `media-r2-credentials` declared through storage's `r2CredentialsRegistry` factory — one factory, so every declaration of a name agrees on every axis, which is what `aggregateSecretRegistries` demands before two capabilities may share one. `pithy media provision` writes both, and takes an `--r2-api-token` for the token that rides alongside the key pair. Re-run it after upgrading; it is idempotent, and a worker reading the old single secret has nothing to presign with. `pithy storage provision` creates the buckets, writes the credentials, and deploys the sweep worker; `pithy add` still touches no Cloudflare account. The R2 S3 access-key pair is supplied by the operator — Cloudflare exposes no API for minting one, and the manifest says so rather than promising otherwise. `pithy storage deprovision --storage` and `pithy media deprovision --storage` empty the bucket before deleting it — aborting any multipart upload left in flight, then draining every key — because R2 refuses to delete a bucket that is not empty, which is every bucket anyone has actually used; emptying one is an S3 operation, so both take the same key pair `provision` did, and both resolve it before a single worker comes down.

- [#86](https://github.com/pithy-sh/pithy/pull/86) [`0ee382b`](https://github.com/pithy-sh/pithy/commit/0ee382b9c6eafbbe42f79fd9ac225ed11bbfb03f) Thanks [@kingmesal](https://github.com/kingmesal)! - New seam: entitlements. `@pithy-sh/core` now owns what an entitlement is, how a request resolves the caller's, and `requireEntitlement("pro")` — the gate that belongs on a paid route's line beside `requireAuth()`. **The uncomposed default denies**, which is the one deliberate difference from the audit seam: a missing audit write cannot grant anyone access, but a missing entitlement check can, so a Worker with no provider composed holds nothing and every gate 403s. The gate lives in core rather than in the provider for the same reason `requireAuth()` is copied into each capability instead of imported from `@pithy-sh/auth` — a gate that arrives with a package fails open when that package is absent. Denials are audited through the `emit()` seam as `entitlement/denied`, and the reason (genuinely unentitled, or nothing wired) rides in `detail`, where an operator sees it and a client never does. Runtime denial is the backstop, not the primary defense: `pithy doctor` and `pithy dev` now compare the `requireEntitlement()` calls in a Worker's own source against whether any composed capability declares that it provides entitlements, and report the gap — so a Worker gating on entitlements with nothing to resolve them reads as a composition error at development time rather than as production 403s that are indistinguishable from a user who has not bought anything.

- [#86](https://github.com/pithy-sh/pithy/pull/86) [`0ee382b`](https://github.com/pithy-sh/pithy/commit/0ee382b9c6eafbbe42f79fd9ac225ed11bbfb03f) Thanks [@kingmesal](https://github.com/kingmesal)! - New package: `@pithy-sh/payments` — three payment rails (Apple, Google, Stripe) resolving to one cross-rail entitlement, in the adopter's own Worker and D1. Buy Pro on iOS, be entitled on the web, with no hosted data plane holding the purchase history. The load-bearing distinction is that a product is not an entitlement: `pro_monthly` and `pro_annual`, across three stores' catalogs, grant one key — `pro` — and gating code names the key through core's `requireEntitlement("pro")`, never a SKU. The catalog lives in `pithy.config.ts` rather than in D1, because an entitlement mapping is policy and belongs in git; a new SKU costs a deploy, which is the correct trade. Every write converges on one idempotent projection keyed on `UNIQUE (rail, providerTransactionId)`, so a client submission, a provider webhook, and a reconciliation pass produce the identical row — a dropped client call costs nothing and a replayed webhook changes nothing, and a replayed transaction returns 200 with the existing purchase rather than an error. The projection is monotonic on the provider's own event time: providers do not guarantee delivery order, and last-write-wins would let a stale `expired` arriving after the `renewed` that superseded it silently revoke a paying subscriber. The rule cuts both ways, so a client submission is dated by the provider rather than by us whenever what it read is a snapshot instead of live state: a completed Stripe Checkout Session reads `paid` for ever, refund or no refund, and dating it now would let a buyer re-post the session id from her success URL and outrank the refund already recorded against that payment intent. `expired` and `never_paid` are likewise two different endings, and only one of them credits — a period we were paid for that has lapsed still fulfills its `grants` clause, while a purchase that terminated before any money cleared grants nothing and credits nothing, because there is no payment to claw back either. `in_grace` carries a date as well as a status, because grace only grants while `expiresAt` covers the retry window and the paid period has already ended by the time a store reports grace at all: Apple's window lives on the renewal info beside the transaction, so the Apple rail verifies that payload too and carries the later of the two dates — reading the transaction alone would record a billing retry and revoke the subscriber in the same commit. Every purchase carries its store environment, so a sandbox StoreKit transaction can never grant a real entitlement. Entitlements are read from a materialized D1 row per request — no KV cache, no token claims, so a revocation is immediate — and the row's `expiresAt` is rechecked on every read, because a subscription can lapse with no notification arriving; the stored flag is an optimization, the timestamp is the truth, and a read never writes. Webhook authenticity is genuinely verified on all three rails: Apple's JWS against its pinned public certificate chain — every link signed, every window checked, every certificate above the leaf required to be a certificate authority, and Apple's own marker extensions required on the leaf and its issuer, so a chain assembled out of a developer's own Apple-issued certificate is refused rather than believed; Google's Pub/Sub push OIDC token resolved by `kid` from Google's published keys and checked for audience, because Google signs every project's push tokens with the same keys and the audience is the only claim that makes one ours; Stripe's HMAC verified rather than compared, inside a timestamp tolerance that is the replay window. A cron Workflow re-verifies subscriptions the webhooks missed, audits the drift it finds, and fulfills what it repairs — because webhook-only systems rot silently, repeated drift means the webhook path is broken, and whoever discovers a billing period is the only one who can still pay for it. A refunded one-time Google purchase revokes its entitlement even though Play's voided-purchase notification names no product and its one-time lookup demands one: an order id is what a Play purchase is keyed by, so the stored row supplies the product the store would not. A period a renewal has replaced is settled once and counted apart from drift, since every rail answers about a subscription's current transaction whichever row it is asked about: comparing an ended period against its own successor always disagrees, and left as drift it would have made the webhook-health signal measure how long a catalog had been selling. Ledger fulfillment is opt-in per product and reached through a guarded optional import, with a ref derived from the purchase and the currency so double-crediting is prevented by a `UNIQUE` constraint rather than by careful handler code; clawback on a refunded consumable is opt-in too, and a failed clawback is a recorded, queryable `payments/clawback_failed` rather than an exception, because routing around the ledger's overdraft guard would mean a negative balance or a silent write-off. Manual grant and revoke ship default-denied behind a control-plane scope and are audited, since they are the only way an entitlement appears without money moving. A grant is held against the projection, so a support comp of a key the catalog also sells survives the user's next renewal instead of being quietly re-derived away; a revoke releases the hold, which keeps it from becoming a permanent block on a user who later pays. Ending a paid entitlement is a refund through the store, because that is the record the projection reads. A catalog edit is a write too: dropping a key from a product's `entitlements` would otherwise leave every holder of it entitled forever, so the projection clears every non-manual key a user holds that no current product grants, on that user's next purchase event. And the derivation stays inside D1's hundred-parameter cap whatever the catalog does — it names its candidate products once, as a CTE, and binds them as one JSON parameter `json_each` expands back into rows, because a statement over the cap shares the purchase write's batch and would mean no purchase touching that key could be recorded at all.
  
  The client surface is headless in the package — `useEntitlement`, `usePurchase`, `useSubscription`, `useCheckout`, over a framework-free fetch layer, with `react` as an optional peer and neither module exported from the package entrypoint — because a scaffolded paywall is written once and never rewritten, and store rules move under it. `@pithy-sh/ui-react` gains the paywall and subscription screens that render those hooks — the subscription screen reads each entitlement's `granted` before its date, because the server applies the expiry on every read and a refunded purchase comes back granted-false with nothing wrong with its timestamp, an entitlement route guard a route module opts into with one export, and the `virtual:pithy/payments` projection carrying only what a browser may know. The CLI adds payments to the capability catalog, offers its screens from `pithy ui add`, and gains `pithy payments provision` and `pithy payments reconcile` — the second doubling as the support tool for "my subscription isn't showing up". `pithy seed` writes the shared example cast three purchases, one per rail and one per product type. Setup is the genuinely hard part, so the package ships a numbered console walkthrough per rail. Licensed MIT.

- [#88](https://github.com/pithy-sh/pithy/pull/88) [`fcb9502`](https://github.com/pithy-sh/pithy/commit/fcb950247371ca44c978b600d5bc1bdbd72b93b9) Thanks [@kingmesal](https://github.com/kingmesal)! - The `control-plane` seam: inbound, adopter-authenticated admin access to your own Worker, with no data plane in between.
  
  `control-plane` has been a declared strategy with nothing behind it. Now it is real, and it ships present-and-denying: a Worker that composes it and has never been connected answers every control-plane route with 403, and there is no flag that changes that. `pithy dashboard connect --env production` is the deliberate second step; `pithy dashboard disconnect` is a row you delete, immediate and needing nothing from anybody else.
  
  The credential is asymmetric. A management client holds an Ed25519 private key; you hold, rotate, and revoke the public one. Nothing secret of yours ever leaves your infrastructure, so a breach on their side is not a breach on yours — which a shared HMAC secret could never have offered. Each call carries a 60-second, single-scope token bound to a digest of its own body, checked against a replay set, and audited under its own actor kind, so what a management client did is answerable separately from what your users did.
  
  Rotation is append, prove, then expire — never replace. A rotation that fails leaves the old key working rather than locking anyone out. Proof is by use: the call that retires a key must itself be signed with the successor, because naming a live key is not evidence you can sign with it. The Worker refuses an expiry that names a key other than the one that signed, and refuses one that would leave no live key at all. Lockout is the one failure mode with no recovery path, so it is rejected rather than trusted not to happen.
  
  Revocation comes at two sizes. `pithy dashboard disconnect` removes the connection; `pithy dashboard revoke-key` pulls a single leaked key and leaves the rest standing. Both are writes to your own D1 and need nothing from the client — revocation that required the other side's cooperation would not be revocation.
  
  A control-plane call creates no user and no session. A management client is not a user of your app, so it lands on `c.var.controlPlane` and never on `c.var.auth` — otherwise every `requireAuth()` in every capability would pass for it.
  
  Capabilities contribute their own admin routes behind `requireControlPlane(scope)`, and those routes deny in a Worker that never composed the seam. `@pithy-sh/payments` is the first: manual entitlement grant and revoke now sit behind a real credential instead of the interim scope check they shipped with.
  
  They also **describe** those routes. `GET /control-plane/manifest` reports every composed capability with its admin routes — full path, method, and required scope — so a management client composes its calls from the Worker rather than from a route table it ships with. That matters because `basePath` is configurable: an adopter who mounts payments at `/billing` gets a manifest naming `/billing/entitlements/grant`, where a client assuming the default would have 404'd. Each route's scope against the connection's grants is what lets a client gray out what it may not do instead of discovering a 403. A capability with no management surface reports an empty list, because "composed but nothing to administer" and "not installed" are different facts. The declarations are checked against the router that actually mounted, so a manifest cannot quietly drift into lying.
  
  The minting side ships too. The seam is MIT and never gated by tier, so building your own management client against your own Worker is a real option, and `pithy dashboard connect --public-key` registers a key with no dashboard involved at all.

- [#96](https://github.com/pithy-sh/pithy/pull/96) [`1f6afb8`](https://github.com/pithy-sh/pithy/commit/1f6afb89661b03639018c6854616d8a26931d24b) Thanks [@kingmesal](https://github.com/kingmesal)! - New package: `@pithy-sh/support` — an inbound support inbox that lands mail in the adopter's own D1, classifies it on their own Workers AI binding, and links each sender to the account and purchases their app already knows about. Support is the employee a solo developer cannot hire, and every piece needed to build one was already in the catalog; nothing composed them.
  
  Mail arrives through Cloudflare Email Routing at the Worker's single `email()` entry. Support claims what is addressed to it on the SMTP envelope recipient, never on a `To:` header — anyone can put a support address in a header on a message routed elsewhere. From there the guard bounds it, `postal-mime` parses it including multipart and attachments, the HTML is sanitized through the runtime's own parser, the raw MIME goes to R2 unchanged, and the row lands in D1. Only then is classification dispatched, as a Workflow: an inbound handler has a tight CPU budget, and a model that is slow or briefly down must never take the persistence of somebody's support request with it. Threading is on `In-Reply-To` and `References`, never on the subject.
  
  Classification produces three axes from one call — category, priority, sentiment — because together they make a sortable inbox rather than a labeled one. The inference lands on the adopter's bill, and their customers' support mail never leaves their infrastructure. Model output is validated against the declared enum and falls back to `uncategorized` on a miss, because a text model always produces a plausible-sounding label and an invented one silently poisons every filter downstream. The model id and confidence are stored with every classification and the history is append-only, so a reclassification pass after a model upgrade can tell which rows came from which model. The taxonomy is federated: eight categories ship, chosen to map to action rather than topic, and an adopter adds their own with `defineSupportCategories`.
  
  Everything is derived from immutable mail. A wrong classification is recomputed, not repaired. There is no assignment and no status workflow — a status field is a state machine, and state machines attract SLAs, escalation, and reporting, which is a ticketing product and explicitly not this. Two exceptions: per-viewer read and snooze flags, which nobody coordinates around, and `archived`, one shared boolean meaning done, audited so that who marked a thread done is answerable from the trail rather than from an ownership column.
  
  Replies go out through `@pithy-sh/email`'s durable send path so they carry the adopter's domain and DKIM and set `In-Reply-To` and `References` correctly — only the Worker holds the chain, and implemented dashboard-side, threading breaks in the customer's mail client and every conversation fragments. Alongside it ships a federated catalog of canned replies: starting points a human picks, edits, and sends. They are body text rather than email templates, and nothing is ever sent automatically.
  
  `From:` is treated as a claim and stays one. Under Cloudflare Email Routing there is no sender verdict a Worker can trust — Cloudflare evaluates DMARC, since its `reply()` API requires a valid result, but does not reliably hand it to the Worker (`Authentication-Results`, `Received`, and `DKIM-Signature` are all reported missing from the delivered message), and once the MTA's own header is absent a header the sender wrote is indistinguishable from one an MTA wrote. So the match still happens — a sender resolves to an account, because that is the useful part — while the claim never does: `sender.authenticated` is false unless the adopter has set `guard.trustAuthenticationResults`, and purchases, entitlements, and the account's own `emailVerified` are withheld on an unverified match. A name beside an address is a guess an operator can sanity-check; an itemized purchase history is what somebody issues a refund on. Verifying DKIM inside the Worker is the real answer and is deliberately left for follow-up.
  
  The admin surface is `control-plane` only and default-denied, across five scopes rather than one admin flag — reading an inbox exposes every customer's private correspondence, while replying sends mail to a real person under the adopter's domain, and those are not the same permission. Listing is cursor-paginated on `(receivedAt, id)`, never offset, because mail arrives at the front of the order the list is sorted by.
  
  Search is keyword search: people look for a word they remember, not a concept. The default is an unindexed `LIKE` scan, adequate for an inbox measured in thousands of messages. FTS5 is available behind `search: { fts: true }` and is off by default for a reason worth stating — `wrangler d1 export` refuses to dump any database containing an FTS5 virtual table, failing outright rather than skipping it, and the check runs server-side across the whole database, so enabling it costs the adopter the export of every other table in their project too.
  
  The index itself is **not a migration**. It holds nothing that is not derived from `pithy_support_messages`, and `reindexThread` rebuilds it on demand, so `pithy support provision` creates and drops it to match the config — a provisioned resource like the bucket and the routing rule. That is what makes the flag safe to toggle: composing it conditionally into the migration set meant turning it off removed an already-applied migration, which Kysely reads as corruption and which blocks `pithy migrate` for **every** capability sharing the database, not just support. Until a re-provision catches up, a configured-but-absent index falls back to the `LIKE` scan rather than failing the inbox route.
  
  `@pithy-sh/email` gains three columns on `pithy_email_jobs` — `replyTo`, `inReplyTo`, and `references` — plus the enqueue inputs that set them and a `supportReply` template. They are folded into `email_0001_init` rather than added as a second migration: nothing is published yet, so an unreleased migration is code rather than a contract, and a project that has already migrated has nothing to reconcile. A column per field rather than a generic headers bag: a bag would let any caller set `Bcc` or `From` on a message the adopter's domain signs. `@pithy-sh/core` gains the six `support/*` error codes. `@pithy-sh/cloudflare`'s `CloudflareEmailRoutingManager` gains `removeWorkerRoute`, matched on the rule name rather than the address so a teardown cannot delete a rule an operator wrote by hand for the same mailbox, and its rule listing now pages to exhaustion — a truncated list reads as "no such rule", which would make provisioning duplicate a rule on every run and a teardown report mail stopped while it kept arriving. The CLI gains the catalog entry and `pithy support provision`, which creates the bucket, deploys the classification worker per environment, and creates the Email Routing rule last — creating it first would deliver real customer mail to a Worker whose classifier is not deployed yet.
  
  Cloudflare Email Routing takes over a zone's MX, so a support address belongs on a subdomain and never on the apex. That is said in the README, the manifest scaffold, and the config description, because it must be known before anything is run rather than discovered afterwards.
  
  Licensed MIT.

- [#97](https://github.com/pithy-sh/pithy/pull/97) [`c645d19`](https://github.com/pithy-sh/pithy/commit/c645d190022da1bde420d1f03c30bbd98f007234) Thanks [@kingmesal](https://github.com/kingmesal)! - New package: `@pithy-sh/testers` — the roster, the invitations, and the fourteen-day clock for the closed test Google Play makes every new personal developer account run.
  
  Twelve testers, opted in for fourteen continuous days, before production access is granted. Google says the days must be consecutive, so losing one tester on day nine effectively restarts the clock. There is no screen anywhere that tells a developer where they stand, and that absence is the whole problem this solves.
  
  **Pithy's count is an estimate from your own invite records. Google's count is authoritative and no API exposes it.** That sentence is not a disclaimer bolted on afterwards; it is the shape of the package. The Play Developer API's tester resource holds one field — a list of Google Groups — and cannot read an email roster, the opt-in count, the continuous-day streak, or a tester quietly opting out. `docs/store-apis.md` sets that out with citations, because the most valuable thing this capability can tell an adopter is what it cannot do.
  
  So the honesty is structural rather than advisory. Every figure derived from opt-in records is named `estimated`, so `estimatedHeldDays: 9` reads as a claim about our own records where `optInStreak: 9` would read as a fact about Google. The estimated half and the observed half are separate objects with literal `source` discriminators, so a developer cannot reach the number without typing the word `estimated`. The disclaimer is a required, non-nullable field on every cohort and on the envelope, so the spread-into-a-card path still carries it. `successProbability` is nullable, because "we cannot see this cohort at all" has to be representable rather than faked as a plausible 0.5 — and it is capped below one, because nothing here is ever certain. A meta-test enforces all of it, on the reasoning that the person who reads "this is an estimate" and the person who writes `if (heldDays >= 14) applyForProduction()` are the same person on different days.
  
  The clock is replayed from an append-only event log rather than stored as a counter. A counter can only be overwritten, which destroys both the old value and the evidence that it changed; replaying makes a correction an insert, and every snapshot written beforehand survives as an accurate record of what Pithy believed on that day — which is exactly what a trend chart claims to show. Only four things move a tester's state, and inactivity is not one of them: the moment a cron may lapse someone for going quiet, the count stops being a record of who confirmed and becomes a guess dressed as a record. Days are counted in UTC and the response says so, because Google's boundary is undocumented and may not be ours.
  
  **The half that is fact is activity, and it is the part nobody else has.** Because `@pithy-sh/auth` owns sessions and the device registry, a tester's invited address resolves to their user and from there to when they last opened the app. A tester dark for eight days is the one most likely to have quietly gone, and that is actionable on day eight rather than on day fourteen when the count finally moves. Activity is never treated as opt-in continuity — someone who confirmed and never opens the app still counts toward Google's twelve. Testers who never sign in report `never_linked` rather than `inactive`, and their health is `null` rather than a low score: absence of evidence is not evidence of risk, and an app whose test flow needs no sign-in would otherwise render entirely red.
  
  The forecast reports reaching the target and holding it separately, because multiplying them destroys the only actionable information in the pair — "62%" tells a developer nothing, while "you will reach twelve but hold it 65% of the time" tells them to invite four more people this afternoon. The hold half is an exact Poisson-binomial over each tester's own survival probability: deterministic, exact in the tail where the answer lives, and explainable in one sentence. The survival priors are numbers we chose rather than values fitted to anyone's data, every one of them is a config field, and the API says `calibration: "default"` out loud.
  
  A daily Workflow writes one snapshot per cohort per UTC day, and that table is what makes the trend chartable at all. The opt-in figures could always be replayed; activity could not — sessions expire and rotate, and a tester who was quiet on the ninth but active on the eleventh leaves no trace on the twelfth that they were ever quiet. Each snapshot carries its own precomputed deltas and a one-sentence trend reason, so a summary card renders from one row and cannot disagree with the chart drawn from the same series.
  
  Every nudge carries the tester's own way out, on every kind rather than only the marketing-shaped ones. A testing program repeatedly asks one person for something over a fortnight, and someone being chased must be able to stop it. Withdrawing takes a confirmation rather than a link-follow, because it rotates the tester's token and cannot be undone without a fresh invitation. Chasing also stops on its own after three unanswered messages — the cooldown bounds how often a tester is mailed, and without a ceiling on how many times, a person who never answered would have been contacted every three days for the life of the cohort.
  
  Nudges ship default copy for every kind, because a capability whose mechanism works only if you buy a dashboard is a capability that does not work. A per-tester cooldown is enforced server-side on every path including the daily pass, since a nudge trigger with no guard is a button that mails the same twelve people repeatedly. A control-plane caller may override the words and only the words: a subject and a plain-text body, wrapped in this capability's own envelope. **There is no field that accepts HTML, and that is a security boundary rather than a style preference** — supplied content goes out over the adopter's own DKIM signature, so unconstrained markup would turn a leaked dashboard credential from a disclosure problem into a phishing platform running from a domain those testers already trust. The body renders as an array of HTML-escaped paragraphs, so markup arrives as visible text structurally rather than by filtering, and the subject is stripped of control characters because the threat there is header injection instead.
  
  **A tester's journey is two emails, and the order is forced by the store rather than chosen.** A store opt-in page only works once that address is already on the tester list — and adding an address to a Play email list is precisely what the Play Developer API cannot do, so it is a manual step in the console. Sending the store link first produces `App not available`, which reads to a tester as a broken app. So the first email asks whether they will help and records their answer, `pithy testers pending` prints who is waiting to be added, and the second email carries the link once they are. That split also keeps the count honest: agreeing to test is consent, not enrollment, and counting it as one would inflate the estimate with people who said yes and never joined. `accepted` and `opted_in` are separate states for exactly that reason, and signing in to the app moves neither — that is activity, and it belongs entirely to the observed half.
  
  The store's own opt-in link is configuration rather than something a developer has to keep finding: pasted once with `pithy testers create --store-url`, frozen onto the cohort, and carried by the email. Pithy will not derive it from a package name, because Google documents no format for it. And the second link **renders** that URL rather than redirecting to it — a 302 would make the adopter's Worker a redirector, and it leaves nowhere to put the two instructions that prevent most failures: open it in a browser rather than the store app, and sign in with the address the email reached you at.
  
  The confirmation link is a high-entropy token on the tester's own row rather than a signature, on a `public` route, because a tester must be able to answer from an email on a phone with no account — requiring a sign-in would mean the one event the whole count rests on happened only for the subset willing to create an account first. Holding it in a row rather than a signature buys three things: removing a tester **revokes** their link where a signed one could only expire, no secret is read anywhere, and `pithy testers invite` therefore builds a working invitation against any environment rather than only against local dev. It is idempotent, which is a requirement rather than a nicety: email clients prefetch links and people click twice, and a second visit that re-stamped the opt-in date would reset a tester's streak on entirely ordinary behavior. An unknown token and a revoked one return identical words, so the route is not an oracle for which cohorts or testers exist.
  
  Read, write, and send are three separate control-plane scopes. A single `testers:admin` flag would mean a credential issued to read a roster could also mail every person on it, and mailing is the operation whose blast radius reaches outside the adopter's own systems.
  
  `pithy testers provision` deploys the prebuilt daily-pass Worker per environment and writes the `TESTERS_DAILY` binding the app Worker cannot write itself — wrangler demands a `name` and a `class_name` on every `workflows` entry and the deployed name is per environment, so `pithy add` emits none and this completes it. The provisioner is unusually small, and that is the point: no bucket, no index, no secret, no master key. What is left is a template, a deploy, and a binding.
  
  `pithy testers` covers the whole flow — provision, deprovision, create, list, invite, pending, roster, status, remove, close, and run — each non-interactive and `--json`, so a closed test is runnable from a terminal with no dashboard involved. `run` enqueues real mail: `enqueueEmail` writes a row into `pithy_email_jobs` and the email worker delivers it, so the CLI needs no sending domain of its own and no secret to build a link. `@pithy-sh/core` gains the eight `testers/*` error codes; `@pithy-sh/email` gains the one envelope template this capability sends everything through.
  
  Every knob in the config is read by something. `snapshotHourUtc` sets the deployed cron rather than sitting beside a schedule hardcoded elsewhere; `maxNameLength` bounds a name on the route and on both CLI paths. A `--store-url` that is not a store URL is refused where it is written rather than accepted and then silently disagreed about by the pass and the route — the disagreement mailed every tester a link that enrolled nobody while the opt-in estimate climbed on the way through.
  
  The daily pass runs one Workflow step per cohort, so a cohort that fails loses its own day rather than every later cohort's — the darkness histogram cannot be recomputed after the fact, so a lost day is lost for good. A pass re-run on a day it has already covered adds to that day's send record rather than replacing it, and a deployment with no `baseUrl` skips nudging and says so rather than throwing partway through and taking the snapshot with it.
  
  A day is corrected once it has actually ended. The pass runs at 05:00 and writes a row keyed to a day it is five hours into, so everything that happened in the other nineteen hours was missing from it — and nothing went back. The next morning's pass now replays the finished day and rewrites the opt-in half of that row, marking it `backfilled`: the clock replays exactly, the activity figures cannot be reconstructed after the fact, and that split is what `backfilled` tells a chart. Without it the stored series contradicted the replay it claims to record, and every post-05:00 opt-in plotted a day late, permanently.
  
  A closed cohort sends nothing further, on every path rather than one. `closedAt` was consulted by a single filter, so invite, resend, nudge and `run --cohort` all carried on mailing a finished program. The chase cap is the same shape: three unanswered messages stopped the daily pass and nothing else, so a dashboard could chase an unresponsive address every three days for the life of the cohort. Both are now enforced where every path converges.
  
  **A withdrawal is the tester's own decision, and it is durable.** `lapsed` has exactly one producer — the opt-out route the tester followed themselves, having been shown a page that says they will not hear from the test again — so unlike `removed` it is never a state the developer chose. Re-inviting a withdrawn address is refused. Every other send path already refused one; `invite` was the exception, it sends by default, and it is the path a routine contact-list re-import takes. Removing a tester stays reversible, because that is the developer's own act on their own roster and undoing it takes nobody's consent away.
  
  Write scopes do not confer read. The three control-plane scopes exist so a management client can mail or manage a roster it was never granted permission to read — the nudge preview returns ids rather than addresses for exactly that reason, and `resend` and `remove` now do the same. The address still reaches the audit trail, which is where it belongs.
  
  Licensed MIT.

- [#103](https://github.com/pithy-sh/pithy/pull/103) [`c58405e`](https://github.com/pithy-sh/pithy/commit/c58405ef35bf57cbd0ddf70c5f8651bba90d6b4f) Thanks [@kingmesal](https://github.com/kingmesal)! - Everything between the control-plane seam and a management client that can actually address a project and read something from it.
  
  **A Worker's address is declared once.** `domains: { prod: { pattern, zone } }` in a Worker's own `pithy.config.ts`, per environment, and the `routes` entry with `custom_domain` and `vars.BASE_URL` are generated from it. Three commands used to reconstruct that address three different ways — `pithy env` scraped the first route, `email provision` and `turnstile` read a hand-set `BASE_URL`, and `deploy` scraped whatever URL wrangler last printed — and nothing noticed when they disagreed. One resolver replaces all three, preferring the declaration, falling back to a route and then to the var, so a project that predates this keeps working and is never told to migrate. `pithy init` and `pithy worker add` ask for it against the account's **real Cloudflare zones**, so a typo fails at `init` with a list of what exists rather than at `deploy` with a Cloudflare error to decode; the prompt is skippable, and it degrades to free text when the account is unreachable.
  
  **`pithy deploy` proves the Worker it shipped is the one answering.** `GET /health` now reports the running build, and deploy probes the *declared* domain and asserts the version matches what it just shipped. A liveness check would not catch the failure worth catching — the old version answering happily at the declared domain while the deploy landed somewhere else. It retries through propagation, and reports a gradual rollout as inconclusive rather than failed.
  
  **`CF_VERSION_METADATA` is finally bound.** The logger has always read it and `docs/LOGGING.md` has always documented it, but no template declared the binding, so the `version` field was absent in every scaffolded project and nobody could correlate a log line to the deploy that produced it. Both scaffolds now emit it, `pithy upgrade` adds it to an existing project, and a parity test holds the two generators together — two unsynchronised producers is *how* it went missing. The id reaches five consumers: every log record, every audit event, the control-plane manifest, a `pithy-worker-version` header on every control-plane response, and the deploy check.
  
  **The manifest reports both version axes.** The Cloudflare build id says *which build* — the answer for forensics. The composed `@pithy-sh/*` versions, per capability and never aggregated, say *which features* — the answer for "should this customer upgrade" and "who is exposed to what we just fixed". A Worker cannot read its own `package.json`, so each package's version is stamped into a committed constant with a CI check against drift.
  
  **Registration is self-sufficient.** `pithy dashboard connect` resolves the Worker URL itself instead of demanding `--worker-url`, names its Worker and refuses ambiguity in a multi-Worker project, and sends the seam's `basePath` — the one address a client cannot discover, because it *is* the manifest's address. Without it an adopter who mounted the seam at `/admin` registered cleanly, passed the ping at the assumed path, and then 404'd on every call.
  
  **Admin routes on the capabilities that shipped before the seam.** `@pithy-sh/auth` (find and read users with sessions and devices; revoke a session, sign a user out everywhere, revoke a device — no impersonation), `@pithy-sh/audit` (page the trail, read one event in full), `@pithy-sh/email` (jobs by status and in detail, retry, the suppression list), `@pithy-sh/ledger` (balances and history, read-only). Least-privilege scope per operation, audited including reads, keyset pagination on every list through one shared core helper, and each declaration drift-tested against the router that actually mounted.
  
  **The replay guard holds.** A control-plane token is now spendable exactly once, claimed with `INSERT … ON CONFLICT DO NOTHING` on the `jti` primary key — strongly consistent, wherever the requests land. The KV guard it replaces had no compare-and-set and was eventually consistent across colocations, so a replay arriving at a different colo inside the propagation window passed. Narrow is not harmless: a nudge sends real people a second email. KV stays selectable behind the same interface with the race stated; the D1 default needs no KV namespace at all.

- [#102](https://github.com/pithy-sh/pithy/pull/102) [`5668f08`](https://github.com/pithy-sh/pithy/commit/5668f0874a8df0fa9ad8477f3e1b48b46c181054) Thanks [@kingmesal](https://github.com/kingmesal)! - Every audit event now records the project, environment, and Worker it came from, so a shared database and an exported log both stay attributable.

- [`e92f107`](https://github.com/pithy-sh/pithy/commit/e92f107a61fdd0e94c733f21bbc50fdb477f4047) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add <capability> --eject` copies a capability's source into your repo and rewires it to the local copy — fork and own it, accepting it no longer upgrades with the package.

- [`14ea4eb`](https://github.com/pithy-sh/pithy/commit/14ea4ebc48d29c0ee4bce102998afdadba39458f) Thanks [@kingmesal](https://github.com/kingmesal)! - Audit logging is wired into every CLI command that changes something real, not just `pithy token`. `deploy`, `secrets` (set/rotate/remove and provisioning), `remove` (including the `--drop` that destroys tables, and a declined confirmation recorded as `denied`), `add`, `turnstile`, `email`, `provision`, `feature destroy`, and a `seed --redo` schema reset all record what happened, to what, and under which token — with destructive actions at `warning` or `critical`. Secret **names** are recorded; values never are.
  
  One shared helper (`createCliAudit`) replaces the bespoke copy that lived in `pithy token`, and it returns an **always-callable** emitter rather than an optional one, so a call site never guards — matching core's in-Worker `noopEmit` seam. Auditing stays entirely optional: when the project does not compose `@pithy-sh/audit`, the package will not resolve, the environment's audit database is unresolvable, or credentials are absent, the emitter is inert and costs nothing (the capability check short-circuits before any file read or client construction). Writes are non-fatal — a dropped audit event is logged, never allowed to break the command it was recording.

- [#37](https://github.com/pithy-sh/pithy/pull/37) [`a4ab423`](https://github.com/pithy-sh/pithy/commit/a4ab423f07fd8d77061930c602444d5e9562d208) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add <capability>` now installs the package, wires your config and bindings, and runs its migrations in one step — you pick the mount path, the handlers stay in the package.

- [`0ada38f`](https://github.com/pithy-sh/pithy/commit/0ada38fdf7c4f32ae14cc2760b4a57e2642927f1) Thanks [@kingmesal](https://github.com/kingmesal)! - `@pithy-sh/cli`: the `pithy` binary lands — `init` scaffolds a deployable Worker, `add` wires capabilities, `migrate` runs the registry. Full flags and `--json` everywhere; humans and agents drive the same commands.

- [`6f31178`](https://github.com/pithy-sh/pithy/commit/6f311786f8e2784d4fae7d95c9070e16e37e48c5) Thanks [@kingmesal](https://github.com/kingmesal)! - Seed any test environment from your own Zod-typed fixtures — local or live — with `pithy seed`. Author a `defineSeed` set once and it composes library-before-app, exactly like a migration, validating every row against your real table schemas before a single insert runs. D1 and KV writes are idempotent and never destructive; media assets upload to Images or Stream once and record their UUID for every run after. Production stays opt-in twice over: a set must list it explicitly, and the command still refuses without an exact confirm phrase.

- [`288848e`](https://github.com/pithy-sh/pithy/commit/288848e849f2aadf1f9444b3db03d94b781a0e1b) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy migrate --env` now promotes migrations to staging and production over the D1 API, and `pithy deploy` ships your Workers to Cloudflare — both runnable by hand or in CI. The migration bookkeeping tables move to `pithy_migrations` / `pithy_migrations_lock` so they never collide with an adopter's own Kysely migrations.

- [`d74ce14`](https://github.com/pithy-sh/pithy/commit/d74ce140f5c19848eb7415d6b6ee86815107f83c) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy remove <capability>` cleanly reverses `add` — unwiring config and bindings and uninstalling the package — leaving your data untouched unless you opt in with `--drop`. It is a manual, interactive-only command.

- [`14ea4eb`](https://github.com/pithy-sh/pithy/commit/14ea4ebc48d29c0ee4bce102998afdadba39458f) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy seed --redo` rebuilds an environment's data from scratch: roll every migration back, run them all forward again, then seed. Seeding is deliberately non-destructive — D1 is `INSERT OR IGNORE`, KV skips an existing key — so editing a fixture's values and re-seeding silently did nothing. `--redo` is the way to make edited fixtures actually land. Because the schema comes back empty, the ordinary writes just work.
  
  **It is destructive: every row in every table the migration registry owns is gone, hand-inserted data included.** So it carries its own gate, stricter than the seed gate. `--yes` means "this is not dev" and was designed to authorize an additive write; it does not authorize a drop. Any non-`dev` reset needs the exact phrase `yes, i really want to reset <env>`, passed as `--confirm-reset` or typed at a prompt that states the loss first. The phrase names its environment, so one env's cannot be pasted at another. `dev` stays free. CI still automates it by passing the flag. Every reset is audited before the drop begins, at `critical` severity off `dev`.
  
  Adds `resetMigrations` to `@pithy-sh/core`, and `resetProject`/`previewReset` to the CLI's migration layer — the same plan and driver as `migrate`, so a reset works against local Miniflare and remote D1 alike.

- [#75](https://github.com/pithy-sh/pithy/pull/75) [`3dab85f`](https://github.com/pithy-sh/pithy/commit/3dab85fea342ac3938a15b8953139a7f5148b9a3) Thanks [@kingmesal](https://github.com/kingmesal)! - Ship the six missing standard commands from `docs/CLI.md` §1.1: `worker`, `dev`, `env`, `upgrade`, `alias`, and `doctor`.
  
  - `pithy worker add|list|remove` — manage the project's Workers under `apps/<name>/`, each with a co-located `pithy.worker.jsonc` manifest (a file you own; `wrangler.jsonc` stays wrangler's). Discovery keys on the manifest, so a non-Worker process (a Vite frontend) can join the dev set. Adding a worker reconciles the feature's pinned ports without moving any existing worker.
  - `pithy dev` — the multi-worker local orchestrator. Verifies each worker's pinned port on both `127.0.0.1` and `::1` and reports a conflict rather than drifting, labels and tees output to `logs/dev.log`, wires workers to each other over localhost (`*_ORIGIN`), and tears down the whole process subtree cleanly.
  - `pithy upgrade` — reconcile installed, non-ejected capabilities with their current manifests: add missing bindings to `wrangler.jsonc` per environment and missing options to `pithy.config.ts`, never rewriting an adopter-changed value. `--dry-run`, `--migrate`.
  - `pithy doctor` — toolchain state, an update check, and (inside a project) config/binding/migration health that exits non-zero on drift so CI can gate on it. Ships the update notifier: 24-hour cache, per-installer upgrade command, and three opt-out paths.
  - `pithy alias` — install/remove the `p.` shortcut across bash, zsh, fish, PowerShell, and nushell, idempotently and marker-wrapped.
  - `pithy env` — a read-only inventory of every environment's bindings, resolved ids, provisioned state, and dashboard deep links.
  
  All six are non-interactive with `--json`.
  
  **One `pithy.config.ts` per Worker.** `apps/<name>/` is now the only place a Worker lives — there is no root Worker. Each Worker owns its `pithy.config.ts` (`{ capabilities, app }`), `wrangler.jsonc`, and `pithy.worker.jsonc`, because everything capabilities drive is per-Worker: the composed route tree, the bindings written into that Worker's wrangler config, and Durable Object class migrations, which register a class against a specific script. The root `pithy.config.ts` keeps only what cannot be per-Worker — `name`, `tokens`, and `seed.productionEnvironments`.
  
  - `add` and `remove` take `--worker <name>`; with one Worker it is optional, with several the CLI prompts at a terminal and fails with an actionable error under `--json` rather than guessing.
  - `migrate`, `seed`, `upgrade`, `doctor`, and `env` fan out over every Worker and accept `--worker` to narrow.
  - Workers share a resource by declaring the **same binding name** — feature resource names carry no Worker segment, so two Workers that both declare `DB` are backed by one D1, and Workers sharing a database migrate it once. Locally, `dev`, `migrate`, and `seed` persist Miniflare state at the project root so a shared database is genuinely shared.

- [`af1871b`](https://github.com/pithy-sh/pithy/commit/af1871b7e467d4e69e287038deaa0023e9c94ac3) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy token mint` creates scoped, least-privilege, account-owned Cloudflare API tokens for each job and stores them where you point it — no hand-crafting tokens in the dashboard. One `ci-system` credential covers your CI pipeline and grows as capabilities declare what they need; worker-consumer tokens (like the secrets manager's) land in the CF Secrets Store. Mint, list, rotate, and revoke, all non-interactive and `--json`.

- [#254](https://github.com/pithy-sh/pithy/pull/254) [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729) Thanks [@kingmesal](https://github.com/kingmesal)! - Press `l` to open a signed-in browser, instead of pasting a cookie
  
  `pithy dev` no longer prints a session cookie. The ready banner used to hand over a live credential as text —
  `document.cookie = "better-auth.session_token=…"` — to paste into a browser console. A working session token
  rendered on a terminal is a working session token at rest, in a scrollback, in `logs/dev.log`, and in every
  screenshot of either. The seed already flagged that artifact as sensitive; printing it was the one place the
  rule was suspended by design.
  
  Now the banner names the user and offers a keypress: `Dev login: ada@example.com — press l to open a signed-in
  browser.` Pressing `l` opens `http://localhost:<port>/__pithy/dev-login` in whatever browser is default. The
  Worker sets the cookie and redirects to `/`. The value travels from the Worker to the browser and lands
  nowhere else.
  
  `@pithy-sh/auth` registers that route behind **two independent gates, both at registration**: the composition's
  `ENVIRONMENT` must be `dev`, and `CI` must be unset or blank. A route that mints an authenticated session with
  no credential presented cannot be allowed to reach staging or production, and CI runs `dev` compositions
  constantly, so neither gate implies the other and neither is folded into the other. A `staging` composition, a
  `prod` composition, and a `dev` composition under CI each carry no such route at all.
  
  `CI` is now read in one place, `@pithy-sh/core`'s `env/ci.ts`, with `PITHY_OFFLINE`'s rule: any non-blank value
  is set, blank is no override. `pithy dev` forwards it into each Worker as a var, because the host environment
  does not otherwise cross into workerd.
  
  A non-TTY `pithy dev` — CI, a pipe, `--json` — never enters raw mode and never waits for input; the banner
  prints the URL instead. `l` with no seeded session says so and names `pithy seed` rather than opening a URL
  that 404s. A project where several Workers compose auth prints the choices instead of guessing which origin
  to sign in on.

- [#188](https://github.com/pithy-sh/pithy/pull/188) [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy doctor` notices a Worker that is getting nothing.
  
  An upgraded project could have every dev value in its root `.dev.vars`, every generated `apps/<worker>/.dev.vars` written with a header and no values, and a clean `pithy doctor`. The first thing that said otherwise was a 500 from a running Worker: `Missing required bindings: …`. Since [#154](https://github.com/pithy-sh/pithy/issues/154) the root file is not a source for the generated one, so an upgraded project's values sit one file away from everything that would use them — and nothing said so.
  
  Three things are reported now, all of them from local files, none of them fatal to the exit:
  
  - **A Worker whose generated `.dev.vars` carries no values**, by name. A Worker in that state cannot serve a request, and it was one `stat` and one parse away from being detectable.
  - **A registry secret in the root `.dev.vars`, whatever its backend.** The check reached `backend: "d1"` only, on the grounds that `CLOUDFLARE_API_TOKEN` has no local Secrets Store to live in — true of that one name, not of the backend, so `cf-secrets-store` secrets sat there unreported. Backend decides where a *seeded* value lands; it never decided which file a value belongs in. `CLOUDFLARE_ENV_KEYS` — the list the CLI's own readers use — is what decides that now, in one place both checks call.
  - **A key in the root `.dev.vars` that nothing reads**: not a Cloudflare credential, not a registry secret, not declared by anything this project composes. A key the project *does* compose — `SECRETS_ENCRYPTION_KEYS` above all — is named as stranded rather than as deletable, because "nothing reads this" cannot be said safely without knowing what does.
  
  Every key in that file is classified, and the classification is total: a key belongs to exactly one of those states, and the two silent ones are named rather than defaulted. That is the gate — the previous check failed by having a class of key that reached no branch at all.
  
  Reported, never fixed. [#154](https://github.com/pithy-sh/pithy/issues/154) said migration is reported rather than automatic and that is still the right call; reported now means reported.

- [#48](https://github.com/pithy-sh/pithy/pull/48) [`e5b8a60`](https://github.com/pithy-sh/pithy/commit/e5b8a6072612d8e0a331833c0bc6e2b7c86b9ce4) Thanks [@kingmesal](https://github.com/kingmesal)! - New package: `@pithy-sh/email` — D1-backed email jobs with immediate, scheduled, and per-timezone sends, themeable Handlebars templates, and built-in open/click/bounce/unsubscribe tracking.

- [`14ea4eb`](https://github.com/pithy-sh/pithy/commit/14ea4ebc48d29c0ee4bce102998afdadba39458f) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy feature` stands up a branch's isolated environment in one command each — `create` for a seeded local backend, `provision` for its live Cloudflare one, `destroy` to tear it all down. `create` (local, automatic) cuts the `feature/<issue>-<slug>` worktree, reserves a non-overlapping port block and pins one port per worker into the worktree's `.dev.config.json` — fixed for the life of the feature, so N features run at once with no startup race for a free port and every worker has a stable address to wire to — links `.dev.vars` to the repo's one shared secrets file, and migrates + seeds the local Miniflare backend. `sync` (run from the worktree, no arguments) makes an existing worktree ready whatever state it is in: it gives a newly added worker the next free port from the feature's own block without moving any existing worker, and — for a colleague who just pulled the branch — creates the whole machine-local setup (`.dev.config.json`, a port reservation on their machine, the `.dev.vars` links) and migrates + seeds their local backend. `provision` (remote, explicit, run from the worktree) creates one ephemeral CF resource per binding the enabled capabilities declare — named under a branch-first `<project>-f<issue>-<slug>-<resource>` prefix — records each id in a per-feature manifest, writes them into `wrangler.jsonc`, then migrates + seeds; it is idempotent and resumable, so an interrupted run picks up where it left off. It also gives every Worker its environment-scoped script name and retargets each `service` binding at the feature's own deployment, so worker-to-worker RPC in a feature environment stays inside that feature instead of reaching production. Because every name derives from the branch, CI recomputes the same wiring on each push and recovers already-provisioned ids by name — none of it has to be stored or committed. `destroy` deletes the manifest's resources, reconciles the feature's expected names, frees the port block, and prunes the worktree the Linux-safe way. All three run non-interactively with `--json`. Adds KV-namespace and R2-bucket control-plane provisioners (and a D1 `listDatabases`) to `@pithy-sh/cloudflare`, and a `service` target field to `BindingSpec` in `@pithy-sh/core`.

- [#46](https://github.com/pithy-sh/pithy/pull/46) [`1e8c8c7`](https://github.com/pithy-sh/pithy/commit/1e8c8c7f80ca5f3b96ad48c859c90ac264c6c3f3) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy secrets provision` now mints the secrets manager's own scoped Cloudflare API token and writes it straight into the Secrets Store. No more hand-created `.dev.vars` token. `@pithy-sh/cloudflare` gains a reusable account-token client — mint, roll, and delete account-owned tokens from a set of permissions — and the manager token is its first use. The bootstrap token needs `Account API Tokens Write`; a token that lacks it fails fast, with the reason.

- [#213](https://github.com/pithy-sh/pithy/pull/213) [`0ff0cd5`](https://github.com/pithy-sh/pithy/commit/0ff0cd54cb926a015b3bac7383976a36729788d4) Thanks [@kingmesal](https://github.com/kingmesal)! - A project names its Cloudflare account, so one machine can hold several.
  
  `<config>/cloudflare.json` is account-scoped because one account holds many projects. That reasoning is right and incomplete: it assumed one account per *machine*. A developer working across two companies has two, and every project on the machine read the same file — so switching accounts meant editing that file in place, every project silently followed, and the next deploy authenticated successfully against the wrong tenant with nothing anywhere disagreeing.
  
  The root `pithy.config.ts` now says which account a project belongs to: `cloudflare: { accountName: "leed", accountId: "a1b2c3…" }`.
  
  `accountName` selects `<config>/cloudflare.<name>.json`. Absent resolves `cloudflare.json` exactly as before — a single-account machine is untouched, and there is nothing to migrate. It must be a bare token, and that is enforced by the config's own schema rather than where the path is built: the name becomes a file name in the config directory, which sits outside every checkout where `ensureScaffoldPath` and the atomic writer never reach it. `../../etc/passwd`, `a/b`, empty, and a control character are all refused on load, naming the config and the value.
  
  `accountId` is a pin, not a credential. The nickname means whatever each machine says it means, so two developers on one repository can both have that file pointing at different accounts and nothing in the repository would disagree. With the pin, every command that resolves credentials compares the resolved `CLOUDFLARE_ACCOUNT_ID` against it and refuses on a mismatch, naming both ids and the file — including when the id came from the `process.env` overlay, which is CI configured for the wrong account and the one place that deploys to production. An account id is an identifier rather than a secret, so it is safe in a repository, including a public one. Optional, and it earns its keep the moment more than one person deploys.
  
  `pithy init` writes all three at one moment. It asks for the token first, lists the accounts that token can see (`listCloudflareAccounts`, new in `@pithy-sh/cloudflare`), and uses the account's own name, slugified, as the default nickname — one visible account is a confirmation, several are a picker, and choosing the account supplies both the id and the name, so `init` no longer takes an account id on trust. The pin is written by default and can be declined. A slugified name goes through the same schema as a typed one, and a name that slugifies to nothing is asked for rather than guessed at. A token too narrowly scoped to list accounts falls back to asking, as before. A non-interactive `init` writes no `cloudflare` block and resolves `cloudflare.json`, unchanged.
  
  `pithy add secrets` records `SECRETS_STORE_ID` into the file the project selected. `pithy doctor` names the resolved file on every run — including the terse all-green report, which is the run most likely to be followed by a deploy — and reports a pinned mismatch as its own state, decided before anything reaches the network, so a wrong-account run never authenticates even to be verified. It fails the exit, and `--json` carries `configPath`, `accountName` and `accountMismatch` beside the existing fields.
  
  **Which account a resolution is for is now an argument, not an ambient.** `cloudflareEnv`, `resolveCloudflare`, `cloudflareConfigPath` and `writeCloudflareConfig` take a required `account`; `projectCloudflareAccount(projectDir)` is where a value comes from, and it loads the project, so the ordering that would otherwise be implicit is the `await` in front of it. The first shape of this kept the selection in a process-wide holder that `loadProject` published into, and six call sites resolved credentials before it had — including the pair handed to `wrangler deploy`, where the failure is a successful deploy to another company's tenant. Omitting the account is a type error now; `null` is the deliberate "this project names none", and `cloudflare/accountArgument.test.ts` holds every `null` in shipped source to a written reason.

- [#225](https://github.com/pithy-sh/pithy/pull/225) [`128f0d3`](https://github.com/pithy-sh/pithy/commit/128f0d32907cbcc3856c38dc4b2d590e1423b156) Thanks [@kingmesal](https://github.com/kingmesal)! - Give the CLI a way to say no ambient credentials, and make `doctor` say where its credentials came from.
  
  `PITHY_CONFIG_DIR` relocates the config *file*. It never touched the `process.env` overlay, and that overlay is right — CI supplies `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` as environment variables and has no file at all. The consequence was that redirecting the config directory looked like isolation and was not: `pithy doctor` in an empty scratch directory reached a real Cloudflare account off a token the shell had exported hours earlier, and reported `reachable (token active)` about an account nobody in that session had named. Twice.
  
  `PITHY_OFFLINE=1` is the word that stops it, and `pithy doctor --offline` is the same word at a prompt. Pithy stops reading the credential pair out of the environment, and `doctor` reports **not checked** rather than probing. It never fails the exit — nothing was established — and the version lines say `skipped` rather than blaming a registry nobody asked. An adopter on a plane gets a full report and a green exit.
  
  It is a variable rather than a flag on every command because it bites in the one function all of them resolve credentials through, and because a variable is inherited by a spawned `pithy`, `wrangler`, or test runner. It gates the environment and not the file: a credential you wrote down is not one you forgot you exported. So `PITHY_CONFIG_DIR=/tmp/scratch PITHY_OFFLINE=1` resolves nothing at all, which is the guarantee people already believed the first variable gave them.
  
  `PITHY_CONFIG_DIR` was not made to imply it. That conflates *read config from here* with *do not use the environment*, and CI legitimately means the first without the second.
  
  Separately, and for when a call is made anyway: the `Cloudflare:` line now names **where the credentials came from**, not only which file was resolved. In CI those are different answers — the resolved path holds nothing and the environment does the authenticating — and `; from ~/.config/pithy/cloudflare.json` was the report naming a file it had not read. `credentialSource` in `--json`, beside a new `offline`.
  
  The overlay itself is unchanged, and CI with environment credentials and no file is tested to stay exactly as it was.

- [#83](https://github.com/pithy-sh/pithy/pull/83) [`b84ec9e`](https://github.com/pithy-sh/pithy/commit/b84ec9ec2b785d4756067f6fdc8c4780bf978e1e) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy ui add react` scaffolds a React 19 front end into a Worker and wires it end to end — HMR against real bindings in dev, one origin in production, and passwordless sign-in already working when auth is composed. Every route Pithy provides now declares its params, query, and body on the route itself, validated by one mechanism.
  
  Two edges change what a caller sees. Free-form params — `userId`, invite `id`, room `code`, media and session ids, email tokens — are now shape-checked and can answer 400 where they previously reached a store. And a validator on the route line runs before the handler, so a request that is both malformed and unresolvable now returns 400 where it used to return the domain's 404.
  
  One more is a behavior change worth knowing about: a **repeated** query parameter is now a 400 on any validated query. `?window=a&window=b` previously resolved to one value silently; `@hono/zod-validator`'s `query` target hands the schema an array, which a scalar field rejects.
  
  Two more become correct rather than merely different. A body Hono cannot parse at all is now a 400 instead of a 500. And `turnstile()` reads the response token off a clone of the request, so a request that passes the humanity check still reaches the handler behind it — previously the gate consumed the body and only worked when it denied.

- [#100](https://github.com/pithy-sh/pithy/pull/100) [`0bb29e2`](https://github.com/pithy-sh/pithy/commit/0bb29e26617e3003ea1229415b623e0bb658f205) Thanks [@kingmesal](https://github.com/kingmesal)! - Every resource, secret, and token Pithy provisions is now named for your project, so two projects in one Cloudflare account can never quietly share — or destroy — each other's data.

- [#188](https://github.com/pithy-sh/pithy/pull/188) [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy secrets edit` opens the dev secrets file wherever it lives.
  
  Since the file moved to `<config>/<project>/secrets.jsonc` it is outside every checkout — nothing to gitignore, nothing a `git add -A` reaches, nothing an `npm pack` carries. It also stopped being something you could open, and "resolve the path yourself" is not a workflow. A symlink back into the project would have fixed that and undone the move: a link is exactly what `tar`, backup software, a Docker build context and `npm pack` follow.
  
  The command resolves the file, opens it, validates what comes back, and writes it atomically at `0600`.
  
  **The edit is never the thing that is lost.** Your editor opens on a draft beside the real file, so the real file is only ever replaced by text that has already parsed and validated. An edit that does not parse is reported and handed straight back to you *with your text in it* — re-opening the file would silently discard everything you typed, and what you were pasting may be the only copy of that value in existence. An edit that still will not validate, that your editor abandoned, or that lost a race with a `pithy add` in the next terminal is kept in a file the error names.
  
  **The editor is resolved in one place**: `$VISUAL`, then `$EDITOR`, then `notepad` on Windows and `nano` (else `vi`) elsewhere. A known GUI editor given no wait flag is refused by name with the flag to add — `EDITOR=code` returns the moment the window opens, so waiting on it validates a file nobody has touched yet. Without a terminal at all, the command refuses and prints the path instead of hanging on an editor CI will never close. A test fails the build if a second module ever resolves an editor for itself.
  
  Nothing it prints or throws carries a secret value — not the notice, not the `--json` payload, not a validation error, and not the `detail` behind it. There is a test that says so.
  
  A broken dev secrets file no longer tells you to run `pithy seed`. Every command reads that file and the seed is rarely the one that failed; the message names the file and says what is wrong with it, and leaves the command to whoever ran it.

- [#45](https://github.com/pithy-sh/pithy/pull/45) [`20c4f6c`](https://github.com/pithy-sh/pithy/commit/20c4f6c55b628318a700840ca9584b433eeaca3d) Thanks [@kingmesal](https://github.com/kingmesal)! - Secrets-manager workers now read the Cloudflare API token from the Secrets Store, and every secret — master keys included — is stored in one versioned format.

- [#53](https://github.com/pithy-sh/pithy/pull/53) [`3a65e71`](https://github.com/pithy-sh/pithy/commit/3a65e71641d23d34a73d0b73128c7c02f0e65410) Thanks [@kingmesal](https://github.com/kingmesal)! - New package: `@pithy-sh/turnstile` — stackable humanity-check middleware plus automated CF widget provisioning, with test keys wired automatically in dev and staging. Core drops `turnstile` from the `VerificationStrategy` union (it is composable middleware, not an identity strategy), adds the `turnstile/*` error codes, and gains a `dependsOn` peer-capability seam enforced at `createBackend` assembly. `@pithy-sh/cloudflare` Turnstile widget creation takes a mode (managed/invisible); the `pithy turnstile` command provisions and tears down widgets.

### Patch Changes

- [`5367798`](https://github.com/pithy-sh/pithy/commit/5367798875f200a46ec7e7a51c223e39a8b83380) Thanks [@kingmesal](https://github.com/kingmesal)! - A live suite that skips now says which fixture it wanted, and where to make it.
  
  Some suites need a real thing a human makes once in a console — a Turnstile widget on a `workers.dev` hostname, a zone with Email Routing on it, an OAuth client. Until now each one gated itself on whatever `process.env` read its author happened to write, and a run with nothing configured printed "skipped" and nothing else. Two failures hide in that silence, and both have cost this repository time: a gate that throws on a missing fixture turns "you have no credentials" into "the kit is broken", and a run where everything skipped is indistinguishable from one where everything passed.
  
  `LIVE_FIXTURES` in `@pithy-sh/cloudflare/src/test-utils/fixtures` is the estate, declared once. `fixtureReady("turnstile-widget")` is the boolean a `describe.skipIf` negates, and `docs/FIXTURES.md` is the document every skip line points at — with a test that fails if a fixture cites a section nobody wrote.
  
  **Absent means skip, never fail.** A checkout with no credentials runs the whole suite green. The report is what makes the skip visible: it runs from `globalSetup`, once per run, before a single suite is collected, and **before the credentials are read** — a contributor with no account is exactly who needs telling why the run went quiet, and gating that explanation on the thing it explains is how it goes silent for them. It never throws, exactly as the debris sweep beside it does not.
  
  **Three outcomes skip, and only one of them is fine.** `absent` is nobody having configured anything. `declined` is a switch deliberately off. `malformed` is somebody who tried and failed — an empty string from a CI job exporting an unset secret, whitespace, or the literal text `undefined` from a shell that interpolated nothing. Each is non-empty enough to pass a `Boolean(value)` check and reach Cloudflare, which answers 401 three frames later. None of them fails the run; all of them are named. That is [#323](https://github.com/pithy-sh/pithy/issues/323)'s distinction one layer up: "not set" is a claim, and it is made only when nothing was set.
  
  `PITHY_LIVE_DEPLOY` moves onto the helper and becomes a word rather than a non-empty string: `1`/`true`/`yes`/`on` arms the secrets deploy round trip, `0`/`false`/`no`/`off` declines it, anything else is malformed and skips. It deploys real Workers and deletes them again, so `0` had to mean no.
  
  A value never appears in a line, in any outcome, and a test plants one and proves it.

- [#133](https://github.com/pithy-sh/pithy/pull/133) [`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add secrets` wrote a config that could not load.
  
  `@pithy-sh/secrets` shipped no `src/index.ts`, so the import `pithy add` writes — `import { secrets } from "@pithy-sh/secrets/src/index"` — resolved to nothing, and every later `pithy` command failed on the config rather than on the cause. The package now has an entrypoint: the capability factory, the registry helper and its schemas, the two accessors, the table map. Nothing else. `pithy eject secrets` was broken by the same gap and works now too.
  
  A test in the CLI checks every catalog entry against the package it names — the file exists, and it exports the factory. The defect was invisible to both packages because each only ever looked at its own tree.
  
  `add`, `remove`, and `eject` now read the config's imports through one set of rules instead of three hand-built strings. The import is found by the name it binds and acted on by where it comes from: the package, any deeper path into it, or an ejected copy. `add` refuses, before writing anything, when the name is already bound to something else — it used to wire the registration anyway and let the adopter's own module answer as the capability.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - A scaffolded project can run its first `bun install`.
  
  `pithy init` wrote `"@pithy-sh/core": "^0.0.0"` into `apps/<worker>/package.json`. Nothing under `@pithy-sh/*` is published, so the first command after scaffolding 404'd — and the link script an adopter would fix it with runs on `postinstall`, which is the install that just failed. The kit dependency is now stamped from core's own version, and while that version is `0.0.0` — the marker for "not released" — no range is written at all. The package resolves from a linked checkout either way; only the range fails. The first release makes the range real with no change here.
  
  `pithy init` says where the kit comes from while it is unpublished, rather than leaving a 404 as the introduction.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy ui add` names the worker by its directory.
  
  A Worker has two names: it deploys as `<project>-<worker>` and it lives at `apps/<worker>`. `pithy ui add` took the first and wrote it where the second belongs, so a project scaffolded `--name replay --worker board` got `./apps/replay-board/tsconfig.client.json` in its root solution file — a reference to a directory that has never existed. `bun run typecheck` stopped on TS6053, and Vite, which resolves a worker's config through that same file, could not load `apps/board/vite.config.ts` at all: `pithy dev` left a dead server on a project the adopter had not yet touched.
  
  Everything the flow names is a path or a `--worker` value, and both are the directory — the solution file's references, the client's `tsBuildInfoFile`, the actionable errors, and the `worker` field of `--json`. The deployed name belongs in `wrangler.jsonc` and nowhere else.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy init` wires the worker's `.dev.vars`.
  
  The kit's convention is one `.dev.vars` at the project root, symlinked into each `apps/<worker>/`. `pithy worker add` has always made that link; `pithy init` never did. So a plainly scaffolded project had a root file the runtime never opened, and every secret `pithy add` mints into it reported as *absent* — the value present, unreachable, and the adopter hunting for something they already had.
  
  `pithy init` now seeds the shared `.dev.vars` from the example it already ships and calls `wireFeatureDevVars`, the same implementation `pithy worker add` uses. One convention, one implementation, called from both places that make a worker.
  
  `.dev.vars` is gitignored, so the link cannot be committed: a fresh clone of a scaffolded project still makes its own.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy worker add` produces a worker that installs, and leaves nothing behind when it cannot.
  
  The literal `"@pithy-sh/core": "^0.0.0"` that `pithy init` stopped writing was still live in the second Worker producer, so every worker after the first 404'd on the install this command runs. Three failures came out of that one line, and all three are fixed.
  
  The range is now `kitRange(PACKAGE_VERSION)`, the same rule `pithy init` follows — nothing written while the scope is unpublished, the real range the day it is.
  
  The install runs **last**. It used to run first and throw, and the `.dev.vars` wiring below it never ran — so every added worker was missing the symlink `pithy init` gives every worker. Ordering settles it: by the time an install can fail, there is nothing left for it to skip.
  
  A failed run rolls `apps/<name>` back. `pithy worker add` refuses a directory that holds anything, so a half-made worker blocked its own retry and `rm -rf` by hand was the only way out. It is all-or-nothing now, and the same command works on the retry.
  
  The added worker's `package.json` also matches the starter's again: Node floor, `deploy:staging` and `deploy:prod`, `@cloudflare/workers-types@^5.20260729.1` and `wrangler@^4.115.0` — a major and sixteen minors behind, in the producer nobody re-reads. `scaffoldParity.test.ts` now covers `package.json` as well as `wrangler.jsonc`, which is what will catch the next drift.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy dev` makes the `.dev.vars` link a fresh clone cannot inherit.
  
  The project keeps one `.dev.vars` at its root and links it into each `apps/<worker>/`. Both the file and the link are gitignored, so neither can be committed. `pithy init` makes the link once, for the developer who created the project. Every developer after them clones, writes the `.dev.vars` the example tells them to, and wrangler reports every secret in it absent — the value present at the root, unreachable, and nothing in the project re-making the link.
  
  `pithy dev` now re-makes it on every run, before anything reads a variable. It is the command that runs *after* the file exists — a `postinstall` runs before it, since the usual order is clone, install, then write `.dev.vars`, so the install that would have wired it had nothing to wire. It is idempotent, a no-op when the project has no `.dev.vars` at all, and it replaces nothing but a symlink: a worker holding a real `.dev.vars` of its own keeps it and is named in the output.
  
  A scaffolded project no longer needs a `postinstall` script of its own for this.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy ui add` writes a `@pithy-sh/vite` range the registry can resolve.
  
  The stub hardcoded `"@pithy-sh/vite": "^0.0.0"`. It was dropped only for a project that linked the package in from a checkout — resolved from outside `node_modules`. Every other adopter kept the line, and their next `bun install` 404'd, on a command days away from the one that planted it.
  
  Publication would not have fixed it. The literal never moves, so the release that made every sibling range correct would have left this one at `^0.0.0`, alone and still wrong. The range is now `kitRange(PACKAGE_VERSION)`, the same rule the starter template's kit dependency follows: a real version writes the range, `0.0.0` writes nothing at all. A stub may now declare a `null` range for any package, meaning "needed, but there is no version to name yet".
  
  Found by replaying an adopter sequence from an empty directory against a registry-style install, not by a test — 1704 of those were green.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - A real `.dev.vars` is never replaced by a link.
  
  `wireFeatureDevVars` deleted whatever it found at a target and symlinked over it. Every caller wires *every* worker it discovers, so a command touching one worker rewrote the `.dev.vars` of all of them: `pithy worker add web` in a project whose `apps/board/.dev.vars` held a secret of its own replaced that file with the root file's contents, exited 0, and said nothing. `.dev.vars` is gitignored, so what went was the only copy anywhere.
  
  The policy is now the one the file deserves. A symlink is replaced freely — that is what makes re-running idempotent and re-points a worktree after a rename, and a link holds nothing that is not in the file it points at. A regular file is left exactly as it is and reported back in `kept`, so the adopter is told rather than robbed.
  
  `pithy init` reached the same loss by a second route: the two `.dev.vars` paths it writes were invisible to its collision check, which is walked from the template, and the template ships only `.dev.vars.example`. A pre-existing `apps/<worker>/.dev.vars` is now named as a collision and the run refuses before writing anything.
  
  Two more things about that file, both found in the same review:
  
  - It is created `0600`. `cp` copies the template's mode, so the project's one credential file landed `0664` whatever the umask said — before `pithy add` and `pithy token mint` write `CLOUDFLARE_API_TOKEN` and `SECRETS_ENCRYPTION_KEYS` into it.
  - The link is relative wherever one can reach. An absolute link dangles under `mv`, `cp -a`, rsync or a Docker build context, and wrangler then reports every secret absent while the file sits right there.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - A published `@pithy-sh/cli` carries the starter template it scaffolds from.
  
  `pithy init` resolved `templates/starter` four levels up, at the repo root — outside the package. That
  path exists in a checkout and nowhere else. `npm pack` listed 289 entries, 0 of them a template and 147
  of them the CLI's own tests, so the first command an adopter runs could not work. The docstring already
  admitted the gap and nothing implemented it.
  
  The template stays a single copy at the repo root, vendored into the package by `prepack` and removed
  by `postpack`. A committed second copy drifts from the one the tests hold to the kit's rules, and a
  symlink into a sibling directory does not survive `npm pack`. `files` now allows `src` and `templates`
  and excludes tests: 157 entries, 19 of them the starter, 0 of them a CLI test.
  
  Resolution tries the packaged layout first and the workspace second, and says which install is broken
  when neither is there. The test packs the tarball, extracts it, and asserts against *that* — the same
  question asked of the checkout is the blindness that let this ship, green, for months.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - The `--json` `worker` field is the `apps/` directory in every command, and the deployed script name has its own field, `deployedAs`.
  
  It used to mean the directory in `init`, `ui add` and `ui sync`, and the deployed name in `add`, `remove`, `upgrade` and `worker sync` — one field, two meanings, with nothing in the payload saying which. The two coincide whenever a project and its worker are named alike, which is what kept it hidden.
  
  `ReconcilePlan` gains `deployedAs`; its `worker` is now the directory its own schema always said it was.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - Vendoring publishes what is committed, and nothing else.
  
  `prepack` copied `templates/starter` recursively with no filter, and `files` overrides `.gitignore`.
  Against the real packer, with a maintainer's working tree: `templates/starter/.dev.vars` and an
  untracked scratch file both went into the tarball. That file is where `pithy add` and
  `pithy token mint` write `CLOUDFLARE_API_TOKEN` and `SECRETS_ENCRYPTION_KEYS`. Publishing is
  irreversible.
  
  The allowlist is now the git index — `git ls-files --cached`, copied file by file, never the
  directory. An exclusion filter was the other option and it is the weaker one: a filter has to predict
  the next artifact somebody drops in that directory, and nobody predicted this one. A file ships
  because it was committed, reviewed and pushed. Symlinks are refused, and a failed copy takes the
  half-written `templates/` with it rather than leaving it to shadow the repo root.
  
  `bun run pack:verify` is the post-condition the mechanism lacked. `files` does not fail on a missing
  path, so a pack with lifecycle scripts disabled shipped a CLI with no template at all — silently,
  exit 0, the very defect `prepack` was added to close. No script the manifest declares can run during
  a pack that refuses to run scripts, so the check sits on the artifact instead: it holds a tarball to
  the index, and CI runs it on every commit. `files` carries `scripts/` now, because a published
  manifest naming `prepack` and `postpack` has to carry what they run — and both are no-ops outside a
  checkout, so neither can delete the template out of an installed package.
  
  Template resolution prefers the checkout and reaches the packaged copy second, and it will not leave
  the package to find one. Four levels up from `src/project` is the repo root in a checkout and
  `<node_modules>/templates/starter` in an install — a path owned by any dependency named `templates`.
  It is now reachable only when this module really sits under a repo root's `packages/cli`.
  
  The packaging test asserts the tarball holds *nothing* beyond the committed template, packs a
  throwaway checkout whose working tree is deliberately dirty, and no longer packs the live package
  underneath the suites scaffolding from it. The old assertion was a superset with a secret inside it,
  and it passed.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - An atomic write keeps the file's permissions, and its link.
  
  `writeFileAtomic` wrote a `.tmp` sibling and renamed it over the target. A rename replaces the target completely, so everything the target *was* had to be carried onto the temp file first. Two things were not, and both failed in silence.
  
  **Its mode.** `pithy init` chmods `.dev.vars` to `0600`. The first `pithy add` or `pithy token mint --store dev-vars` wrote through here and handed it back the temp file's `0664` — at exactly the moment it started holding `CLOUDFLARE_API_TOKEN` and `SECRETS_ENCRYPTION_KEYS`. The mode of an existing target is now kept, and `writeFileAtomic` takes the mode to *create* one with; every `.dev.vars` this CLI creates is `0600`. The temp file is created restricted rather than widened after the write, so the secret is never on disk world-readable, not even briefly.
  
  **Its link.** `apps/<worker>/.dev.vars` is a symlink at the project's shared file. A rename over a symlink does not follow it — it deletes it and leaves a private regular file holding a stale copy. That made this the third producer of the loss [#142](https://github.com/pithy-sh/pithy/issues/142) was filed about, and the one that survived the fix: the wiring afterwards correctly sees a regular file, reports it `kept`, and never repairs it, so the worker silently stops seeing every secret the shared file gains. Links are now resolved and written *through*; a dangling one has its destination created rather than the link replaced, and a chain that loops is refused.
  
  **One policy for a symlink that points somewhere else.** The wiring replaced any link it found, which `pithy dev` — running it on every start since [#139](https://github.com/pithy-sh/pithy/issues/139) — turned into a daily silent undo of a link a developer deliberately pointed elsewhere. Nothing that reaches a real file is replaced now, a link no differently than a file: a link decides which secrets a worker runs with, and swinging it back is the same substitution by another route. A link is re-pointed when, and only when, it reaches nothing — the dangling case, which is the one the wiring exists to repair. A link already reaching the shared file is left alone rather than re-created, which closes a window where the worker had no `.dev.vars` at all.
  
  `kept` carries which of the two it was, and where a link goes. `pithy dev` names both. `pithy worker add` was dropping the list entirely, so a sibling keeping its own `.dev.vars` went unmentioned by the command that found it; it is in the report now, and in `--json`.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy ui add` and `pithy worker add` say what `pithy init` says when the kit range is dropped.
  
  Both silently omitted a `@pithy-sh/*` dependency and then exited 0 — `worker add` over a `src/index.ts`
  importing `@pithy-sh/core`, `ui add` over "Install the packages: npm install", which succeeds and then
  fails the build on the missing Vite plugin. One function decides that wording for all three commands.
  
  `@pithy-sh/core` and `@pithy-sh/vite` are now a Changesets `fixed` group, which is what makes the
  `@pithy-sh/vite` range `pithy ui add` derives from core's version honest after the first release.
  
  The `wrangler` pin has one home instead of three, and the two Worker producers are held to the same
  dependency key *sets* rather than to a few named keys.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy worker add` no longer scaffolds through a symlink at `apps/<name>`.
  
  The gate read the directory with `readdir`, which follows links, so a link pointing at an empty
  directory anywhere on disk answered "empty" and the whole worker — plus a `.dev.vars` link — was
  written outside the project, exit code 0. It now asks `lstat` about the path itself, and asks before
  the directory is made, so a refusal creates nothing and the rollback has nothing to unlink.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - A change to the starter template runs the tests that guard it.
  
  CI plans its test matrix by mapping changed paths to workspace packages. `templates/starter` belongs
  to no workspace and is not repo-wide, so a PR touching only the template resolved to nothing: zero
  packages, `any: false`, every test job skipped. Measured before the fix, on a one-line edit to
  `templates/starter/pithy.config.ts` — `count: 0`. The regression test holding a published CLI to the
  template it scaffolds from never ran on the PRs that change that template.
  
  The template is `@pithy-sh/cli`'s asset — the CLI scaffolds from it, and the CLI's suite is the only
  one that reads it — so a `templates/` change now plans that package. Not the whole repo: this is a
  narrowing the affected calculation was missing, not a repo-wide file.
  
  It could not be written as `--affected --filter=@pithy-sh/cli`. Turbo intersects those two, and on a
  templates-only diff the intersection is empty — the same silence, arrived at by a longer route. The
  affected set is spelled as a filter so it unions with the CLI's, and the two forms return identical
  package lists on a templates-only diff and on a `core` diff that cascades to all 21.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add` says which Worker its minted value did not reach.
  
  `writeDevVars` grew `shadowed` and `undelivered` so a run stops reporting a delivery that did not
  happen. Both of `pithy add`'s direct writes then took `.refused` off the result and dropped the rest,
  so the defect survived at the caller: `pithy add secrets` printed "Minted a dev master key" while the
  Worker answered `Missing required bindings: secret:SECRETS_ENCRYPTION_KEYS`.
  
  One renderer now turns a write's result into lines, shared by `pithy add`, `pithy seed` and
  `pithy dev`. A caller gets every list by taking the only thing there is to take.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - A seeded dev secret is injected into `.dev.vars` as well, so a fresh project still resolves it.
  
  `secretsStore` resolves **every** secret from its injected binding in dev, whatever its registry `backend` — only the deployed branch routes by backend. Moving `auth-session-secret` into the dev secrets file and the local `SECRETS` D1 therefore put it somewhere dev never reads: `pithy init` + `pithy add auth` + `pithy dev` answered `secrets/not_found` on the first sign-in, with the row sitting seeded and unread.
  
  So both. The file is the source of truth, it is seeded into the store, and the value is also injected into `.dev.vars` as the encoded envelope — the shape the store holds, keeping every version rather than collapsing to the current one. `pithy add` carries a value it has just minted across itself, because a project that has not composed `secrets` yet has no registry for the seeder to consult.
  
  This is a transition, not the design. [#153](https://github.com/pithy-sh/pithy/issues/153) routes dev's read path by backend, collapses the two branches into one, and deletes the injection in the same commit.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - Six corrections to how the dev secrets file is read, written, and seeded.
  
  **An unreadable file is not an absent one.** The read answered `{}` for every errno. `ENOENT` is the only one that means "no secrets yet"; an `EACCES` or `EIO` merged into an empty base, and the file's real contents went with the next write. Both the read and the write path now refuse, naming the path and the errno and never a byte of the file.
  
  **A zero-byte file is no secrets.** It hard-failed `pithy add` with exit 1 while the write half of the same module was deciding empty content meant `{}`. One state had two answers.
  
  **Nothing is stored before it is persisted.** A minted value written to D1 before it reached the file was a row nothing explained: the next run found the file still without it, minted a different value, and overwrote the row — for a session secret, every live session invalidated on every `pithy dev`, for as long as the file write kept failing. Minting now happens in one exported place, the file is written, and only what landed is seeded.
  
  **`pithy add` seeds against the config it just wrote.** The run held the module it imported before rewriting `pithy.config.ts`, so the registry it seeded against was the composition from before the add and the secret it had just minted never reached the store. It re-imports past the cache. Under Bun the query busts the cache on a path specifier and not on a `file://` URL — the difference is why this looked fixed and was not.
  
  **A JSONC syntax error carries no cause.** `comment-json`'s `SyntaxError` quotes the source it choked on — the whole file, OAuth client secrets included — and it was attached as `cause`. The line and column are kept; nothing else is.
  
  **`Object.hasOwn`, not `in`.** Four lookups walked the prototype chain: a `currentVersion` of `toString` passed the loader and failed later inside the store, a stale name matching an `Object.prototype` key never reported as undeclared, and a secret so named was silently dropped from a write the caller was told had landed.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - Three corrections where one of two siblings had the rule and the other did not.
  
  **the dev secrets file is narrowed like `.dev.vars`.** The mode was set by the write, and every caller filters out what is already in the file first — so a re-run of `pithy add` reaches the writer with nothing to add and the mode was never touched. A file created at the umask by an older pithy, an editor, or a `cp` stayed world-readable forever, holding the OAuth client secrets `.dev.vars` only carries a copy of. It is now narrowed on every path through the writer, including the one that writes nothing. Narrowing only: a deliberate `0400` survives, and a file that is not a regular file we own is left alone. One implementation, shared by both files, because the rule is about the contents and not the name.
  
  **An unreadable `.dev.vars` no longer reads as an empty one in `pithy add`.** Two sites decided "is this secret already here?" with `readFile(...).catch(() => "")`, so an `EACCES` answered "no" and `add` minted a second value into the dev secrets file. The project then held two different values for one secret, one per file, with nothing to say which had signed what. Both sites now use the writer's own reader, where only `ENOENT` means absent.
  
  **`pithy turnstile provision` says which Worker its value did not reach.** The third call site discarded the whole delivery report, so a Worker with a `.dev.vars` of its own got no sitekey and no secret while the command reported the test secret wired. It goes through the same renderer `pithy add` uses, to stderr, so `--json` output stays one line.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - `.dev.vars` is read honestly, written at 0600, and never widened.
  
  Four faults in the one file that holds the dev master key and every injected session secret.
  
  An unreadable `.dev.vars` read as an absent one: `EACCES`, `EISDIR` and `EIO` all came back as "no
  file", so the next write was built from an empty base and renamed over a file full of values the
  process never saw. Only `ENOENT` means absent now; anything else is an error naming the path and the
  errno, and no line of the file.
  
  `pithy turnstile deprovision` widened the file it wrote. An atomic write is a rename, so the mode
  that lands is the temp file's, and `removeDevVars` passed none — deleting one key handed the whole
  file back at the umask default.
  
  A file already at 0664 was never tightened, because the only thing that set the mode was a write the
  no-op guard correctly skipped. The group and other bits now come off on every run. Narrowing only: a
  deliberate 0400 survives.
  
  And a symlink chain that never ends was followed to the bound and then written through, replacing the
  link with a private file and reporting the value delivered. It is refused out loud.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy token mint --store dev-vars` no longer writes a live Cloudflare token world-readable.
  
  The sink had its own copy of the `.dev.vars` upsert, and the copy called `writeFileAtomic` with no mode. An existing target keeps its own permissions and a file that does not exist yet has none, so creation fell through to the umask: minting for an environment with no `.dev.vars.<env>` yet put a **production** Cloudflare API token on disk at `0664`. Every test covering this wrote into a file the fixture had already created, which is exactly why it survived the mode fix that went in with [#146](https://github.com/pithy-sh/pithy/issues/146).
  
  The sink now goes through `upsertDevVars` — the one thing that should ever be writing one of these files, and the one that already applies `0600` on create. The duplicate is gone with it, along with a second, worse line-matcher: it kept a line's original text when only its indentation differed and never dropped a duplicate key, so a file with the same key twice could be rewritten and still read back the stale value.
  
  Every other `writeFileAtomic` caller was checked. `wrangler.jsonc`, `pithy.config.ts`, `pithy.worker.jsonc`, `package.json`, `.dev.config.json`, `.dev-ports.json`, `.dev-state.json`, `.pithy-feature.json` and the notifier's state file write configuration and local state, no credentials, and are left at the umask deliberately. `.dev.vars` and its per-environment siblings were the only secrets, and had the only two producers.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - An atomic write can no longer be redirected by a file planted at its temp path.
  
  `writeFileAtomic` wrote to `${target}.tmp` and renamed it over the target. The name was fixed, so anyone who could write to the project directory could work it out and put a symlink there first. Every write then went through that link: `.dev.vars` — `CLOUDFLARE_API_TOKEN`, `SECRETS_ENCRYPTION_KEYS`, OAuth client secrets — was written and chmod'd at the planter's chosen path, and the rename afterwards moved the *link* over the target, so every later write followed it too. Nothing to race and nothing in the output to notice: exit 0, `Done.`
  
  The temp file now carries 64 bits of randomness in its name and is created with `O_EXCL`. There is no path to plant at, and anything already at the one chosen fails the open rather than being written through. Two things fell out of the same change. The file is always brand new, so the mode it is created with is the mode it is born with — a leftover from a crashed run used to keep its own permissions through `O_CREAT`, which ignores the mode of a file that already exists. And the failures are `PithyError`s naming the path, not raw `node:fs` errnos: a dangling link into a directory that does not exist used to throw an `ENOENT` straight past the contract `--json` callers parse.
  
  `*.tmp` is gitignored, here and in the starter template. A write interrupted by SIGINT leaves a temp sibling holding the full plaintext, and `.dev.vars.*` only ever covered the one secret file whose name it happened to match.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - An atomic write holds the descriptor it opened, and stops normalizing a path it is about to hand to a
  syscall.
  
  The uid-ownership rule closed the escape. Three holes sat around it.
  
  **The chmod was an arbitrary-chmod primitive.** The exclusive create closed the *write* half of the temp
  path and left the *chmod* half open: `chmod(tmp, mode)` resolves the name a second time, so swapping the
  temp file for a symlink after the open put the mode on the link's destination — any file the invoking user
  owns, set to whatever the write asked for, which at 0666 is a disclosure. Reproduced: a 0600 private key
  came back 0666. `fchmod` and the write now both go through the descriptor, so there is no name left to
  redirect. The `rename` stays path-based because Node offers no descriptor-relative form of it, so the inode
  at the name is checked against the inode the bytes went into first — a narrower race, not no race.
  
  **The walk collapsed `..` past a component that does not exist.** The early return handed the remainder to
  `join`, which normalizes lexically: `missing/../apps/.dev.vars` came back as `apps/.dev.vars`, a path the
  kernel would have refused, rewritten into one it walks — and the surviving components were then traversed
  by the open with the ownership gate never asked about any of them. Reproduced against the real CLI: a live
  `CLOUDFLARE_API_TOKEN` landed outside the project through an `apps` link nothing had checked. Past the
  first missing component the walk resolves nothing and lets the syscall judge the path it was given.
  
  **The adopted mode was not checked for ownership.** Keeping the target's mode is what respects an adopter's
  deliberate 0640, and it is also an instruction read out of a file. Pre-creating `.dev.vars` at 0666 is one
  line of work for whoever can write the project directory and cannot read the 0600 file in it — the position
  every attack here is launched from — and the freshly minted secret landed world-readable with nothing
  reported. A mode is adopted only from a file we own. Deliberately stricter than the link rule, which allows
  root: a root-owned link sends a write somewhere root chose and root reads our files regardless, but a
  root-owned 0666 gives the file to everybody else.
  
  The tripwire that was meant to stop a sixth producer was got past three ways on the first try — `renameSync`,
  a `.tmp` literal spelled any other way, and the same code one directory outside `packages/cli/src`. It
  asked which idiom a file used, which is a guess at intent, and intent is what an evader controls. It now
  asks which modules can reach a rename at all, across the whole repository. That is a fact about a module's
  imports rather than a guess about its meaning, the answer is four files, and a fifth has to be written down
  with a reason. Still a scan over source text, and said so in place: TypeScript 7 ships no parser API, and
  Biome's `noRestrictedImports` with a per-path override is where the rule belongs when the chance comes.
  
  Refs [#151](https://github.com/pithy-sh/pithy/issues/151)

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - An atomic write follows a symlink only when we could have made it, and reclaims what a killed run leaves.
  
  Making the temp file unguessable moved the exfiltration one step earlier instead of closing it. Plant a
  symlink at `.dev.vars` rather than at its temp file and `writeFileAtomic` followed it, adopted the
  destination's mode, and renamed onto it. Reproduced against the real CLI: `pithy add secrets` minted
  `SECRETS_ENCRYPTION_KEYS` straight into a directory outside the project and printed `Done.`
  
  Containment cannot be by location. `apps/<worker>/.dev.vars` links to the project's shared file and a
  worktree's links to the **main checkout's**, outside the tree entirely — the same shape as the attack and
  the opposite answer, so refusing by destination would put [#146](https://github.com/pithy-sh/pithy/issues/146) back. It is by **owner**: `symlink(2)`
  stamps the creating uid on the link and only root may change it, so a link made by the developer running
  the command is distinguishable from one planted by whoever else can write the directory. Every component
  of the path is walked, not only the last — a link three directories up carries a write out of the project
  just as completely.
  
  The random temp name also leaked. Every interrupted run left a distinct `.dev.vars.<rand>.tmp` holding the
  whole plaintext credential file, where the old fixed name was at least overwritten by the next run. A
  finished write now sweeps its target's stale siblings — its own name shape, regular files, ours, and older
  than a minute.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - Say what a failed delete left behind, and stop a write from widening a file it did not create.
  
  A recursive delete that could not finish threw the raw `node:fs` errno and its stack through the `PithyError` contract — unparseable for a `--json` caller — and said nothing about the half-emptied tree it had already made. Reachable by accident: a directory the adopter chmod'd, a file another process holds open. `pithy worker remove board` now exits 1 with "Could not finish deleting apps/board. 8 paths are still there: …", and the errno stays in `detail`, where the codec strips it.
  
  `writeFileAtomic` keeps the mode of a file it rewrites, which is how an adopter's deliberate 0400 survives a token write. It kept a *wider* one too, so a `.dev.vars` pre-created at 0644 handed a freshly minted `CLOUDFLARE_API_TOKEN` to every account on the machine, with nothing reported wrong. The mode a caller asks for is now a ceiling: tighter is adopted, wider is not. A caller that names no mode names no ceiling — those files hold no credential.
  
  And the path walk stopped collapsing `..` above a component that exists and is not a directory. `package.json/../escaped.txt` is ENOTDIR to the kernel every time; the walk rewrote it into a path the caller never named and never checked, and the write landed there. A typo reaches it. The syscall judges the path it was given, and ENOTDIR now names the component in the way instead of telling the adopter to check that the file is writable.
  
  Refs [#151](https://github.com/pithy-sh/pithy/issues/151), [#158](https://github.com/pithy-sh/pithy/issues/158).

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - The gate that was meant to stop a fifth symlink escape banned two probes out of five, and missed it.
  
  `stat`, `statSync` and `existsSync` follow a symlink exactly as completely as `access` does. The test
  added with the last fix banned only `access` and `accessSync`, so it was green on `capabilities/eject.ts`
  — which asked with `stat`, and was the fifth producer. The tripwire had the blind spot of the sweep that
  missed the bug.
  
  The rule is the whole class now, and it names every writing module in the package. Two were unrouted.
  `pithy add <cap> --eject` copied a capability's entire source through a link at `apps/<worker>/capabilities`
  and printed "Done." — reproduced. `pithy ui add react --worker board` wrote ten files of a React front end
  outside the project through a link at `apps`, because `scaffoldFiles` bounded the walk at the worker and
  put `apps` and `apps/<worker>` above it; the walk starts at the project root now. Five other modules follow
  a link on purpose — a mode, an mtime, a `node_modules` path a package manager linked — and each says so in
  one line the test holds it to. An unlisted follower fails the build; so does a listed one that stopped.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy init` from a checkout copied the maintainer's `.dev.vars` into the adopter's new project.
  
  `cp(templateDir(), targetDir, { recursive: true })` had no filter, so the starter arrived as it sits on
  the machine running the command — gitignored files included. Reproduced: a `.dev.vars` holding a live
  `CLOUDFLARE_API_TOKEN` landed in a brand-new project at mode 0664, because `cp` copies the source file's
  mode, and `seedDevVars` then found a `.dev.vars` already there and left it exactly as it was. `git status`
  said nothing, because the file is ignored.
  
  [#145](https://github.com/pithy-sh/pithy/issues/145) read the git index to decide what the published tarball carries, and stopped at the packer.
  `pithy init` is the other reader of the same directory. Both ask `committedFiles` now — one module, in
  `src/`, importing nothing but `node:child_process` and `node:path`, which the packing scripts reach by
  rooting their program one directory higher. The collision gate reads the same allowlist, so `pithy init`
  never refuses over a file the copy would not write. An installed CLI has no index beside its vendored
  template and copies it as it stands: `prepack` built that copy from this same list.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - One gate decides whether a path is safe to scaffold into, and `pithy ui add`, `pithy worker add`, and
  `pithy worker rename` all ask it.
  
  Three more gates followed symlinks. `pithy ui add` wrote six files of the front end outside the project
  through a link at `apps/<worker>/src`, exit code 0. `pithy worker add` did the same with a link one level
  up at `apps` — the level the previous fix never looked at. `pithy worker rename` cleared its own gate on
  a dangling link and died on a raw `node:fs` ENOTDIR, through the error contract `--json` callers parse.
  
  `ensureScaffoldPath` now walks every directory between the project and the target, `lstat`s each one, and
  refuses a symlink or a file with an actionable `PithyError`. A test fails the build if a module that writes
  to the filesystem probes with `access` again.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - Dev resolves each secret from the backend its registry entry names, exactly as deployed does.
  
  `secretsStore` had two branches. Deployed routed by `backend` — a `d1` secret from the encrypted per-environment row, a `cf-secrets-store` one from its binding. Dev routed by nothing: **every** secret came from an injected `.dev.vars` string whatever the registry said. `ENVIRONMENT` was what picked between them.
  
  There is one branch now, and `ENVIRONMENT` decides nothing about resolution. Which environment's values a worker reads was already settled by which `SECRETS` D1 and which master key it is bound to; routing on the var as well was a second answer to a settled question, and it cost three things.
  
  **`.dev.vars` stops carrying application secrets.** [#149](https://github.com/pithy-sh/pithy/issues/149)'s dual-write is deleted in this commit. The file goes back to what wrangler says it is: env bindings, `UPPER_SNAKE`, one namespace. A kebab registry name sitting in it taught every adopter that one of the two conventions was a mistake. `pithy add`, the seeder, and `pithy turnstile provision` each wrote a copy there; none of them does now. The master key and the public Turnstile sitekeys stay, because those genuinely are env bindings, and a `cf-secrets-store` secret stays because there is no local Secrets Store and the binding is the only place a Worker can read one.
  
  **Dev stops being a shape production never sees.** A `.dev.vars` value was decoded leniently, so a rotated secret collapsed to whichever version was current and `pithy secrets rotate --env dev` exercised a path only staging ran. Dev reads the same envelope the row holds, versions and all.
  
  **A `d1` secret with no row but a binding of its own name is named, with the fix.** That is the one shape an upgrade produces — an adopter's pre-[#149](https://github.com/pithy-sh/pithy/issues/149) `.dev.vars` line, or a Workers-runtime test injecting a `d1` value as a bare string. Reading it would put the asymmetry back; answering "not provisioned" about a value sitting right there is no better. It is `validation/invalid_input`, it names the secret, and it says to put the value in the dev secrets file and run `pithy seed`.
  
  `cf-secrets-store` keeps accepting a plain string, permanently. `pithy token mint` writes a raw token, and an entry made by hand or by `wrangler secrets-store secret create` is a plain string too — there is no envelope to find there, and that is not a gap.
  
  **The cost, stated plainly:** a Worker with any `d1` secret now needs its `SECRETS` D1 and a dev master key in dev too. `pithy add secrets` mints both, and a project composing a capability that declares a `d1` secret already needed them to deploy.
  
  A registry secret still sitting in an adopter's `.dev.vars` is inert rather than competing, so the seeder and `pithy add` mint and seed beside it instead of standing down — standing down would leave the Worker with no session key at all. Nothing rewrites their file; `pithy doctor` names the stranded line every run, as a duplicate when the value has already moved and as the migration notice when it has not.
  
  **`writeDevVars` gates every directory it writes beside, through the shared `ensureScaffoldPath` ([#167](https://github.com/pithy-sh/pithy/issues/167)).** The directories come from `discoverWorkers`, which builds `apps/<name>` from a `readdir` that follows whatever `apps` is — so a symlink at either planted a `.dev.vars` link, pointing at the project's shared credential file, inside a directory outside the project, and reported it as `linked`. The sibling in `feature/devVars.ts` documented that defect and had the gate; this module did not import it at all. One rule, one implementation, and a refused directory is reported as `undelivered` rather than thrown — by that line the project's own file is already written, and a planted link in a directory no Worker of theirs owns must not stop `pithy dev`.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - Each Worker's `.dev.vars` is generated. The shared symlink is gone.
  
  `.dev.vars` was one file at the project root, symlinked into every `apps/<worker>/` because that is where wrangler reads it, and symlinked again from a worktree back to the main checkout. That single decision produced four defects — [#137](https://github.com/pithy-sh/pithy/issues/137) (`pithy init` never wired the link, so every minted secret was unreadable), [#139](https://github.com/pithy-sh/pithy/issues/139) (a fresh clone has no link and nothing re-makes it), [#142](https://github.com/pithy-sh/pithy/issues/142) (wiring the link deleted a real file, losing gitignored secrets with no copy anywhere), [#146](https://github.com/pithy-sh/pithy/issues/146) (an atomic write detached the link into a stale private copy) — plus a standing question about a link an adopter pointed somewhere deliberately.
  
  Each was fixed on its own terms. **None of them exists any more**, because none of them can happen to a file that is generated: there is no link to wire, dangle, delete, or detach. They are closed by removal, not fixed again.
  
  `pithy dev` and `pithy seed` now write `apps/<worker>/.dev.vars` from the machine-local bootstrap set and the `.dev.vars.local` overrides. This is cheap only because [#153](https://github.com/pithy-sh/pithy/issues/153) landed: `.dev.vars` no longer carries application secrets, so what is generated is the bootstrap set — the master key, `cf-secrets-store` values, public vars. Two or three lines.
  
  **Never overwrite a file a human wrote.** The generated file opens with a `Generated by pithy` header. A `.dev.vars` without it is the adopter's: the run refuses, names the path, and points at `.dev.vars.local`. It does not overwrite and it does not merge, and `pithy seed` exits non-zero. That is [#142](https://github.com/pithy-sh/pithy/issues/142)'s lesson, built in from the start rather than found a third time in a file every adopter has.
  
  **`.dev.vars.local`, at two scopes.** The root's reaches every Worker; `apps/<worker>/.dev.vars.local` reaches that one and wins. Hand-authored, gitignored, never generated, merged last — so overriding one value for an afternoon needs no edit to the source of truth and is not blocked by the generator. It is for **overrides, not variables**: anything that should exist in production belongs in `wrangler.jsonc`'s `vars`. `pithy doctor` names any `.local` key that is neither a registry secret nor declared there — "this exists only in dev" — and any that shadows a registry secret. Visible, not forbidden.
  
  **A run that changes nothing writes no bytes**, decided by comparing content and never mtime. The header check already has the file in memory, so the comparison costs a string equality; mtime lies in at least five ways, and one of them is not a file at all — upgrading a capability can add a secret to the registry with nothing in the project changing. What it buys is not CPU but watcher churn: wrangler watches this file.
  
  Where the values live: the dev master key and every `cf-secrets-store` value are recorded in `<config>/<project>/dev.json`, as a second tenant beside the dev-login preferences [#131](https://github.com/pithy-sh/pithy/issues/131) put there. A generated file cannot be its own source of truth. A key already in a pre-[#154](https://github.com/pithy-sh/pithy/issues/154) project's `.dev.vars` is adopted rather than re-minted — replacing it orphans every secret encrypted under it.
  
  Also removed: the `vars:local` turbo task and its `ln -sf` in every package manifest, and the `.dev.vars` half of `scripts/worktree.ts`. `pithy init` writes no `.dev.vars` at all. A fresh clone runs `pithy dev` and works, with no postinstall and nothing to remember.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - Dev secrets leave the repository. They live at `<config>/<project>/secrets.jsonc`.
  
  `.dev.vars` sits in the worker's directory because wrangler reads it there — the location is not ours
  to choose. Nothing but our own CLI reads the secrets file, and the CLI resolves its own paths. So it
  does not need to be in the project; it needs to be found.
  
  Everything that followed from having it there followed from that one assumption. A mint into a file the
  project did not ignore. A `.tmp` sibling one SIGINT from a published tarball. A worktree with no secrets
  at all, which then minted a second set and diverged in silence. An `rm -rf` on a checkout taking every
  dev credential with it. Each was patched where it appeared; moving the file removes the class.
  
  No symlink either. A link puts the file back in the field of view of every tool that follows one.
  
  `<config>` is `$PITHY_CONFIG_DIR`, else `%APPDATA%\pithy`, `$XDG_CONFIG_HOME/pithy`, or
  `~/.config/pithy` — the directory `~/.config/pithy/<project>/dev.json` already lives in, resolved by the
  resolver that already existed. The override is required rather than convenient: CI has no home directory
  worth writing to, and without it every test scaffolding one project name writes to one real file.
  
  The directory is `0700` and the file `0600`, held there on every write rather than only on creation.
  
  What goes with it: the gitignore guarantee for the secrets file, because there is nothing in the
  repository to ignore — `.dev.vars` keeps its lines, and `.dev.secrets.example.jsonc` stays, committed,
  as documentation. The worktree link, because every worktree of a project resolves the same path with no
  wiring. Every refusal a write could return, because there is nothing left to refuse.
  
  Because the file is no longer in your file tree, `pithy doctor` prints its resolved path on every run,
  and every error naming it names it absolutely. The path is keyed on your project's `name`, so a rename
  leaves the old directory behind with your values in it — doctor names that too rather than leaving you a
  mystery.
  
  Delete the whole checkout and re-clone: the secrets are still there.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy worker remove` and `pithy remove` no longer `rm -rf` through a symlink.
  
  Both built a path out of a name — `apps/<name>`, and `apps/<worker>/capabilities/<cap>` for an ejected
  capability — and handed it straight to a recursive delete. Reproduced with the real CLI: a project
  scaffolded `--name replay --worker board`, `apps` replaced with a link to a directory outside it, then
  `pithy worker remove board`. The link's destination and everything under it was gone, and the command
  printed "Removed replay-board." and "Done."
  
  Every other escape in this series writes a file somewhere it should not, and recovery is deleting the
  file. These remove a tree, and there is nothing to recover.
  
  `removeScaffoldPath` is the one answer, and the `rm` lives inside it so no caller can route around it. Its
  gate is stricter than the write gate: every component between the project and the target must be a real
  directory, **and** the path must still resolve inside the project once the kernel has walked it — which
  catches a bind mount, a hard-linked directory, and a link swapped in after the check. The project root is
  never a valid target. Refusals are `PithyError` with an action that names a delete, not a write.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - The two seed writers go through the atomic write, and the exemption list is empty.
  
  `writeSeedArtifact` puts the **live dev-login session cookie** on disk. It used a plain `writeFile`: the
  file landed at whatever the umask allowed — world-readable on a default one — and a foreign-owned symlink
  at `logs/dev-login.json` carried it out of the project entirely. It is written owner-only now, through the
  primitive that owns the link-ownership rule; a file already there keeps the mode the adopter gave it.
  
  `seed/media.ts` rolled its own temp-file-plus-rename for the asset-id sidecar: no exclusive create, no
  ownership check, no mode, no sweep of what a killed run leaves. The payload changes what that costs, not
  whether it is the same shape.
  
  `seed/media.ts` was on the rename gate's list with a note saying to route it and delete the line. That is
  this. Nothing is exempted now because nobody got to it yet — every entry left names a rename that is a
  rename.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - Two more escapes, and a tripwire that can see the shapes it was missing.
  
  `pithy worker add` wired a `.dev.vars` symlink through a symlinked `apps/<worker>`. The wiring runs over
  every worker *discovered*, not just the one being added, and discovery reads `apps/` through whatever is
  there — so a link planted at `apps/other` put a `.dev.vars` inside a directory outside the project.
  Where the shared file lives outside the tree, that link is written absolute and points straight at
  `CLOUDFLARE_API_TOKEN`. Reproduced with the real CLI. `pithy dev` runs the same wiring every time.
  
  `pithy init` read "git could not answer" as "this is the vendored template" and fell back to copying the
  directory as it sits. That is right for an installed package and puts [#145](https://github.com/pithy-sh/pithy/issues/145)'s leak straight back on a real
  checkout where git is missing or the repository is broken — `.dev.vars` and all, silently. The two states
  are now told apart by which layout the template resolved from, which the resolver already knew.
  
  The tripwire itself had two blind spots, both self-reported. It defined "a module that writes" as one
  importing `node:fs`, so `ui/flow.ts` — which probes with `access` and writes through `scaffoldFiles` —
  was never examined; this package's own writers now count the same. And nothing anywhere noticed a
  recursive `rm` on a path built out of a name, which is exactly what [#158](https://github.com/pithy-sh/pithy/issues/158)'s two producers were. Both are
  gates now, and each exemption has to be written down.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - Dev secrets cannot reach a managed environment, whatever the caller asks.
  
  the dev secrets file holds minted random dev values. Seeding it into staging or production would not
  set some secrets — it would rotate every one at once: every session invalidated, every signed link
  broken, every OAuth credential replaced with a value the provider has never seen, and no undo, because
  the values it overwrote were the only copies.
  
  The rule was a conditional in one caller out of six. It is now in the seeder. No signature in the
  dev-secrets path accepts an environment — `env` is typed `never`, so a caller that tries to pass one
  does not compile — and the seeder asserts the destination rather than the intent: the store must be
  the project's own local Miniflare-backed dev store, by the path it persists to. A store that will not
  say where it writes is refused too. Permissive-by-default was the bug.

- [#162](https://github.com/pithy-sh/pithy/pull/162) [`2d676e3`](https://github.com/pithy-sh/pithy/commit/2d676e3d9a1f4942462c354f4c7e510700a00ba8) Thanks [@kingmesal](https://github.com/kingmesal)! - A failure that cannot answer says so, dev secrets stop at dev, and a credential file is never rewritten unread.
  
  A failed delete told the adopter the opposite of the truth. `survivorsOf` read "the scan threw" as "the target is gone", and an unreadable directory fails the `rm` and fails the scan for the same reason — so the one case where the whole tree survived printed "Nothing of it is left." Reproduced with the real CLI: `pithy worker remove extra` against a `-wx` directory, six files still on disk. There are three states now, and only one of them is nothing: `pithy worker remove` says "Pithy could not read it back, so what is left of it is unknown. Check it." when it cannot tell, and still lists the survivors when it can. Both errnos stay in `detail`, where the codec strips them.
  
  `devSecretReader` read the project's `.dev.vars` in every environment. `.dev.vars` sits on the operator's disk under every `--env`, so `pithy seed --env prod` handed a prepared set a live local dev secret and wrote it into production rows. [#159](https://github.com/pithy-sh/pithy/issues/159)'s rule is absolute and the adopter cannot opt out, so it lives in the reader: outside `dev` the reading closure is never built, the file is never opened, and a set that asks is refused by name. Provably dev, not merely not-prod — an unknown or misspelled environment refuses too, because the permissive default is the whole bug.
  
  And `upsertDevVars` destroyed the file it could not read. Every read failure was treated as an empty file, and the atomic write then landed a `.dev.vars` holding only the keys being upserted — every other secret gone, with no copy anywhere because the file is gitignored. `EACCES` on a file that plainly exists is enough; no attacker is involved. Only `ENOENT` means absent now, for `removeDevVars` too, which had the same shape and the quieter failure: it returned early and its caller printed success while the credential sat in the file untouched.
  
  Refs [#159](https://github.com/pithy-sh/pithy/issues/159), [#160](https://github.com/pithy-sh/pithy/issues/160).

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add` writes every option the capability requires.
  
  `pithy add` renders one `key: default` per manifest option, and a manifest could only state a JSON scalar. `SecretsConfig.registry` is neither optional nor a scalar, so no manifest could declare it and `pithy add secrets` wrote `secrets({ rotationIntervalDays: 30 })` — a registration missing a required property. `bun run typecheck` on a freshly scaffolded project then failed `TS2741` before the adopter had touched a file, and secrets is the first capability most projects add, because auth, email and payments all read their credentials through it.
  
  An option's manifest value may now be an empty object or an empty array, and `@pithy-sh/secrets` declares its `registry` as one. The contents stay the adopter's — `add` cannot invent a secret — but the key is present, the config compiles, and the comment above it says what belongs inside. `pithy upgrade` reports and writes the same option into a project that composed secrets before this. Neither `--set` nor the interactive prompt will touch such an option: both carry strings, and a registry is not a string.
  
  `scaffoldGates.test.ts` now runs `pithy init` → `pithy add secrets` → `tsc -b` against a real scaffold, which is the sequence that was never run end to end.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy worker rename` gates its source, and the rule stops enumerating verbs.
  
  The destination was gated and the source was not. A symlink at `apps/<from>` was moved as a link, so `apps/<to>` arrived still pointing outside the project — and the `wrangler.jsonc` and `package.json` rewrites that follow the move then went through it. Reproduced against a canary directory: the command reported success and left the canary's two files renamed. The source now goes through `ensureScaffoldPath` as well, with a refusal that describes a move rather than a scaffold, because "the files would land outside the project" is the one sentence an adopter acts on and it was about the wrong command.
  
  That was the seventh producer of one class, and its third verb: **write** ([#147](https://github.com/pithy-sh/pithy/issues/147), [#151](https://github.com/pithy-sh/pithy/issues/151), [#152](https://github.com/pithy-sh/pithy/issues/152)), **delete** ([#158](https://github.com/pithy-sh/pithy/issues/158)), now **move**. The two tripwires guarding it enumerate verbs — one names five link-following probes, the other names `rm` — so both were green on a `rename`. Adding `rename` to a list buys nothing; the eighth producer is `copyFile`, or `link`, or `truncate`.
  
  So there is a third rule, and it asks about the **path**: a mutating filesystem call on a path composed from a name the adopter typed must go through the gate. `node:fs`'s mutating surface is a closed set and all of it counts. It is a heuristic over source text, and it says in the source exactly what it can see — a module's `const` initializers, to a fixpoint — and what it cannot: parameters, a fresh name appended to an already-gated path, a re-export.
  
  Two holes in the older rules closed with it. The rename rule's static-import regex hardcoded `node:fs`, so `import { rename } from "fs/promises"` — the same module, one prefix short — passed it. And both scaffold rules walked `packages/cli/src` alone; they now walk every package's shipped source, with the repository's own build scripts and test harnesses left out deliberately and on record, since none of them ever runs against an adopter's project.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - A delete that did not happen no longer reports success.
  
  `removeScaffoldPath` read every `realpath` failure as "nothing there", and `ensureScaffoldPath` read every `lstat` failure as "missing, and so is everything below it". Neither is true for `EACCES`, `ELOOP`, or a mount that went away. A `chmod 0600` on `apps/` — readable, not searchable — was enough: the gate cleared a path it had never seen, the function returned having removed nothing, and the caller printed success.
  
  Through `pithy remove <cap>` on an ejected capability it is worse. Config and wrangler are unwired first, so the run ended with the capability unwired, its source entire on disk, and an audit record saying `capability/removed`, `outcome: "success"`. A false audit record is the one failure this project cannot treat as cosmetic.
  
  The rule was already written down nine lines away, in `survivorsOf`: only `ENOENT` means gone; anything else the probe cannot answer is unknown. It is now one function all four sites share, so it cannot be true in one of them and forgotten in the others. A path nothing could be established about stops the command and says which errno stopped it, in `detail`, where the HTTP codec strips it.
  
  The root's own resolution gets its own sentence too. Swallowed, its failure printed "it isn't inside the project" — advice to treat a path as hostile, about a target nothing had established anything about, because the project directory could not be resolved.
  
  Tested with a non-searchable **ancestor**. The existing tests chmod the target to 0500/0300, which leaves it reachable through its parent, so both probes succeed and it is the `rm` that fails — which is exactly why this survived a suite that already chmods.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add` seeds a worked example where an empty one would not load.
  
  Three capabilities still left a project that could not typecheck. `ledger` omitted `currencies`, `multiplayer` omitted `games`, and `leaderboard` omitted `boards` behind a `serverAuthoritative` defaulted to the string `"true"` against a boolean field. All three failed `tsc` on a scaffold the adopter had not touched.
  
  [#161](https://github.com/pithy-sh/pithy/issues/161)'s empty literal is the wrong fix here, and that is the whole of this change. Each of the three puts `.min(1)` on its collection with a message saying why — *"A ledger with no currencies does nothing."* An empty seed compiles and then throws `too_small` on the first config load, which `pithy upgrade` reports as "Could not load pithy.config.ts / Install the project's dependencies". That names the wrong cause and is worse than the type error it replaced.
  
  So a manifest default may now be a complete, minimal, working example, and each of the three states one. `ledger` seeds `chips` — one currency, the schema's own first example of a unit that is plainly not money. `leaderboard` seeds an all-time board where the highest score wins: the smallest board that works and the one shape that needs no rank worker. `multiplayer` seeds tic-tac-toe — the built-in `connect-n` model on a 3x3 board, two players, no wagering — the smallest game that actually plays. The comment above each says to replace it. The adopter edits one line instead of inventing a shape from a type error.
  
  `ConfigOptionValue` widens to any JSON value but `null`, stated recursively rather than as `unknown` contents, so a null buried three levels down is now rejected instead of rendered into someone's config file. Rendering is no longer `JSON.stringify`: that quotes every key, and Biome rewrites `{"code":"chips"}` to `{ code: "chips" }` and fails the scaffold's own lint gate. `renderConfigValue` prints the shape Biome would have printed, on one line.
  
  Each of the three capabilities now checks its own manifest against its own factory — the rendered options are type-annotated, so a shape the factory would reject fails the compile, and the factory call is what proves the seed survives the `.min(1)`.
  
  All fifteen addable capabilities now go `pithy init` → `pithy add` → `tsc -b` → `biome check` clean, and fourteen of them load the config they were written into. `multiplayer` is the exception, for an unrelated reason: its entrypoint re-exports the Durable Object, so importing its config outside workerd fails on `cloudflare:workers`. That is its own defect.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - One renderer for a manifest default, one gate for the line it lands on.
  
  [#168](https://github.com/pithy-sh/pithy/issues/168) replaced `JSON.stringify` with `renderConfigValue` so a generated `pithy.config.ts` would already be in the shape Biome prints. It replaced one of two. `pithy upgrade` kept its own copy, so the same manifest produced `[{ code: "chips", name: "Chips" }]` from `pithy add` and `[{"code":"chips","name":"Chips"}]` from `pithy upgrade` — and only the first survived the `biome check` a scaffolded project runs on itself. Both commands now render through `renderConfigOptionLine`, which is the whole line and not just the value, and a test asserts the two commands agree rather than asserting a string. That is what stops a third producer.
  
  The one-line rule was a docstring. Biome breaks any literal past 120 columns and explodes it across a dozen lines, which fails `biome check` on a project the adopter has not touched — the defect [#161](https://github.com/pithy-sh/pithy/issues/161) and [#168](https://github.com/pithy-sh/pithy/issues/168) were both about. Nothing checked it, and the margin was thinner than it looked: multiplayer's seed is 98 columns of 120, and a `battle` game with a two-move catalog reaches 135. It is now a test over every manifest the repo ships, rendered at the indent the writers really use. A sixteenth capability with an oversized seed fails the build instead of an adopter's first `bun run lint`.
  
  `ConfigOptionValue` narrows rather than the renderer growing a copy of Biome's formatter. Three shapes the widened type admitted did not print the way Biome prints: `he said "hi"` renders with escaped quotes where Biome writes `'he said "hi"'`, `1e21` renders as `1e+21` where Biome writes `1e21`, and `"${x}"` renders valid TypeScript that trips `noTemplateCurlyInString`. The alternative was to carry a quote-preference heuristic and a numeric-literal normalizer, and keep both in step with a formatter free to change either — for inputs no worked example should carry. A manifest default is an example; one needing a quote inside a string is already too clever. The schema refuses all three, and `renderConfigValue` refuses them too, so `pithy add --set` fails at the command rather than writing a file that fails the lint gate later.
  
  The test that asserted the escaped-quote rendering as correct is corrected. It pinned a violation of the function's own stated contract, which would have made the fix look like a deliberate assertion being deleted.
  
  Every case above was checked by writing the rendered output to a file and running Biome over it with the scaffold's own `biome.jsonc`. The whole defect class here is guessing what Biome would print.

- [#177](https://github.com/pithy-sh/pithy/pull/177) [`52ad9e6`](https://github.com/pithy-sh/pithy/commit/52ad9e6607bac5d4a1e3f07b240cdac87626212e) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy seed` reads the secret it just seeded.
  
  A prepared seed set asks the CLI for a secret. That reader still opened the project's `.dev.vars` —
  the file [#153](https://github.com/pithy-sh/pithy/issues/153) emptied of every `d1` secret and [#154](https://github.com/pithy-sh/pithy/issues/154) turned into a generated per-Worker artifact. So
  `pithy seed` on any project composing auth's dev-session seed printed two lines that contradicted each
  other:
  
  ```
  Seeded auth-session-secret and email-link-signing-key into the local secrets store.
  Cannot mint a dev session without this environment's auth secret.
  Add auth-session-secret to .dev.vars, then seed again.
  ```
  
  The secret was seeded. The seed that needs it could not see it. And the advice was to undo [#153](https://github.com/pithy-sh/pithy/issues/153) — a
  `d1` value in `.dev.vars` is inert, so following it produced the same failure a second time.
  
  The reader now reads the dev secrets file, `<config>/<project>/secrets.jsonc`: the same source the run
  had minted into two steps earlier, and the only place a dev value is *stated*. It needs no D1 and no
  master key, so it answers where seeds run. There is no `.dev.vars` fallback and no backend branch,
  because there is no second source — a `cf-secrets-store` line in a Worker's `.dev.vars` is generated
  from this file, and a run-wide reader cannot say which Worker's copy it should trust anyway. What is
  given up is narrow and deliberate: a value supplied only through a hand-written `.dev.vars.local`
  override is not visible to a prepared set.
  
  The value goes through the registry and the same conversion that fills the store, so a prepared set is
  handed exactly the bytes the running Worker will resolve — a `text` secret that is not a string is
  refused by name rather than stringified. A name no capability declares reads as absent, because the
  Worker could not resolve it either. [#159](https://github.com/pithy-sh/pithy/issues/159)'s environment gate is untouched: outside `dev` the reading
  closure is never built.
  
  Auth's message names the dev secrets file now. It does not guess the path — that set runs inside a
  Worker with no filesystem, and `pithy doctor` prints the resolved path on every run.
  
  The suite missed all of this because the dev-session seed's tests supply the secret through the
  `secret` seam, so the seam was exercised and the thing behind it never was. The new test composes the
  real seed against a project whose secret is in the new location and resolves it through the real
  reader.
  
  Fixes [#176](https://github.com/pithy-sh/pithy/issues/176).

- [#201](https://github.com/pithy-sh/pithy/pull/201) [`bd9899e`](https://github.com/pithy-sh/pithy/commit/bd9899edc6af695a1ac795e83ff4cb073fd2d929) Thanks [@kingmesal](https://github.com/kingmesal)! - The dev secrets file is the source of the values a Worker receives ([#179](https://github.com/pithy-sh/pithy/issues/179)).
  
  `generateDevVars` reads `<config>/<project>/secrets.jsonc` and the registry directly and materialises
  every `cf-secrets-store` secret into each Worker's `.dev.vars`. It read a **copy** before: `pithy seed`
  routed each value into `<config>/<project>/dev.json` under `vars`, so rotating a value in the file named
  "the dev secrets file" did not reach a Worker until something re-seeded, a removed secret's plaintext
  stayed in `dev.json` forever, and the generated header named a source it did not read.
  
  `SECRETS_ENCRYPTION_KEYS` is a registry secret now — `cf-secrets-store`, `json` against
  `EncryptionConfig`, and `bootstrap: true`, a new registry axis for the one secret a Worker reads straight
  off its binding because it is what the envelope decoder needs to exist. `pithy add secrets` mints it into
  `secrets.jsonc`; the local `SECRETS` store opens from there, and still opens for a project whose key is
  in `dev.json` or in the project root's `.dev.vars`.
  
  `dev.json` keeps only what no registry declares — a Turnstile sitekey has no other home. A registry name
  there is dropped outright, which is what makes a deletion take effect. `pithy doctor` names each one.

- [#201](https://github.com/pithy-sh/pithy/pull/201) [`bd9899e`](https://github.com/pithy-sh/pithy/commit/bd9899edc6af695a1ac795e83ff4cb073fd2d929) Thanks [@kingmesal](https://github.com/kingmesal)! - No minted credential is written into the checkout, for any environment ([#182](https://github.com/pithy-sh/pithy/issues/182)).
  
  Cloudflare's account credentials — `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `SECRETS_STORE_ID`,
  `R2_CREDENTIALS` — are account-scoped, so they live in `<config>/cloudflare.json` at mode `0600` in the
  `0700` config directory rather than in the project root's `.dev.vars`. `pithy init` records the pair at
  the one moment you are holding both. The `process.env` overlay is unchanged, per key, so CI still passes
  them as plain environment variables with no file at all.
  
  `pithy token mint --store dev-vars` writes `<config>/<project>/tokens.json`, keyed by environment.
  It wrote `.dev.vars` for dev and `.dev.vars.<env>` for everything else — so minting for production put a
  live production Cloudflare token in the checkout. Gitignored is not sufficient: `npm pack` does not read
  `.gitignore` when `files` is set ([#145](https://github.com/pithy-sh/pithy/issues/145)), and that path had its own `0664` permissions defect on record.
  
  `pithy add secrets` resolves the account's Secrets Store and records `SECRETS_STORE_ID` — the one moment
  in that key's life anything asks Cloudflare where the store is. Cloudflare permits one store per account,
  so two is refused and named rather than guessed at, zero is explained, and a recorded id is never
  overwritten (a mismatch is reported instead). Nothing here can fail the command: no credentials, no
  network, and no store each cost a sentence.
  
  `pithy doctor` names a `.dev.vars.<env>` still in the project, with its environment, and a Cloudflare
  credential still in the root `.dev.vars`, with the file it belongs in. Reported, never moved.

- [#254](https://github.com/pithy-sh/pithy/pull/254) [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729) Thanks [@kingmesal](https://github.com/kingmesal)! - A co-located route test is a test, not a route.
  
  `src/router.tsx` says its two globs ARE the route registration and must not be edited. They matched `**/*.tsx`, which matches `**/*.test.tsx` — so `home.test.tsx` beside `home.tsx`, the file every other convention in the kit tells an adopter to write, was registered as a route and bundled. Measured in `pithy-sh/dashboard`: a 283 kB Vitest chunk in `dist/client/`, loaded on every page. The suite was green, because running a test was never the problem. A test file carries fixtures, stub tokens, hardcoded ids and comments about how an endpoint fails, and all of it was being served to anyone who asked.
  
  Both globs now take an array and negate `*.test.tsx` and `*.spec.tsx` — the test runner's own names for its own files. Refusing a module with no `path` export would have stopped it *registering* and shipped it anyway; by the time that check runs the glob has already pulled the module into the graph, so the fix is the glob. `router.tsx` stays byte-identical in every template.
  
  The other half was quieter. The starter's node test project collected `apps/*/src/**/*.test.ts`, and a scaffolded front end is `.tsx` to the last file — so the same test ran nowhere, and `passWithNoTests` made that green. It collects `*.test.{ts,tsx}` now, with the Workers-runtime exclude widened beside it.
  
  Two gates, both proven against a planted file. `@pithy-sh/ui-react` runs a real `vite build` over the real `router.tsx` with a test planted beside a screen, and fails if any emitted asset mentions it. `@pithy-sh/cli` holds the starter's include against every extension the UI stub writes, rather than against a literal.

- [#254](https://github.com/pithy-sh/pithy/pull/254) [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy dashboard connect` grants every read the Worker declares, so connecting produces a working surface.
  
  `connect` granted `SEAM_SCOPES` and nothing else. Every pane that reads a customer's data needs a scope that default did not include, so a freshly connected project opened to six panes each saying the credential does not cover this call. `pithy-sh/dashboard`'s own self-connection held `manifest:read` and `keys:rotate`, read `blocked` off the manifest, and never made a single call. Adding the reads by hand made the whole surface work with no other change.
  
  The default is now derived from the Worker being registered: each capability already declares its admin routes with the scope each one needs — the same declaration `GET /control-plane/manifest` reports — and the CLI already resolves the composed set to find the seam's mount point. So a capability that lands a read route is offered on the next `connect` with no list here to keep in step, and no capability the project does not compose is ever mentioned.
  
  **A read is a route, not a name.** A scope joins the default only when every declared route requiring it is a `GET`. `scopeCovers` matches exactly, with no prefix or wildcard rule, so holding a scope confers every route that requires it — one mutating route anywhere makes the whole scope a write however it is spelled. `keys:rotate` is exactly that shape: a key listing and two key writes behind one scope. It stays in the default, because it always was and because dropping it would break `pithy dashboard rotate` on every new connection. Nothing the derivation adds can write, and a test asserts that over the composed seam and a hostile synthetic surface rather than over a list of scope names.
  
  The interactive prompt is read off the same declaration. It used to offer two hardcoded scopes, neither of which reads any of the adopter's data; it now lists every operation their Worker exposes, in each capability's own words, preselected to the default — because narrowing is the point of showing the list at all.
  
  `--scope` still narrows to exactly what is passed, an explicitly empty selection is still empty rather than the default, an update with no `--scope` still leaves the grant alone, and enforcement is unchanged: the adopter's row is the authority, and a narrowed grant refuses every call it left out.

- [#254](https://github.com/pithy-sh/pithy/pull/254) [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729) Thanks [@kingmesal](https://github.com/kingmesal)! - A config Pithy writes is a config Biome would print.
  
  `pithy ui sync --worker board` in `pithy-sh/dashboard` did its job — it found the missing `/control-plane` in `run_worker_first` and corrected it — and then failed `biome check` in the pre-commit hook the CLI itself scaffolds, over four hunks of `"compatibility_flags": [\n "nodejs_compat"\n]` where Biome wants one line. The same run turned a two-line change into 78 insertions, which leaves the real edit somewhere inside a reformat nobody can review.
  
  Every JSONC document the CLI writes now goes through one printer, `project/jsonc.ts`, holding two rules that together are Biome's `expand: "auto"` for JSON. **An array is one line when it fits and one element per line when it does not** — the width decides, so there is nothing to preserve. **An object keeps the shape it already had**, read from the bytes about to be replaced, because both shapes pass Biome and only one of them leaves the diff alone. A span holding a comment is never collapsed. `pithy ui add` went from a 15-line `wrangler.jsonc` diff to a 3-line one, and a `sync` that adds one path is now a one-line diff with the adopter's own expansions and notes untouched.
  
  The starter's `biome.jsonc` stops exempting `wrangler.jsonc` and `pithy.worker.jsonc` from the formatter. Exempting the two files Pithy touches most was the workaround, not the fix, and it left every adopter with two files nothing formats.
  
  The gate runs the adopter's toolchain rather than a literal: the scaffolded Biome config, over the scaffolded `wrangler.jsonc` and `pithy.worker.jsonc`, after the real wiring functions have edited them. It failed on all four counts before the printer landed.

- [#261](https://github.com/pithy-sh/pithy/pull/261) [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c) Thanks [@kingmesal](https://github.com/kingmesal)! - Pithy's screens carry their own stylesheet, so a backfill renders styled
  
  `pithy ui add react --auth` on a project scaffolded `--no-auth` wrote `routes/pithy/sign-in.tsx` and
  reported it as `created`. The screen rendered `stack`, `divider` and `secondary` — classes defined only in
  `src/styles.css`, the file the same run correctly skipped because it is the adopter's. The first sight of
  the feature they had just enabled was an unstyled login page, on a product whose pitch is that the design
  is the product.
  
  Skipping the stylesheet is right. Keeping the rules in it was not: a screen and the rules it needs are one
  artifact, and ownership had split them.
  
  So the templates now ship **`src/pithy-screens.css`**, holding every class name a Pithy screen renders, and
  the screens import it themselves. It is written whenever it is absent, so the run that writes a screen
  writes its rules; `src/styles.css` stays the adopter's and is never touched.
  
  Two properties keep it safe to live beside a design someone else owns. Everything sits in a `@layer pithy`
  cascade layer, and unlayered CSS beats layered CSS regardless of order or specificity — so any rule an
  adopter writes wins with no `!important` and no regard for import order. And the palette is six tokens read
  with fallbacks (`--bg`, `--surface`, `--fg`, `--fg-muted`, `--border`, `--accent`): declare them and the
  screens adopt your colors, declare none and they stand up on their own, following `prefers-color-scheme`.
  
  Two gates keep it true, because the drift that produced this runs in both directions. A test extracts every
  `className` the screens render and every selector the stylesheets define and requires the first to be a
  subset of the second — a screen gaining a class nothing defines now fails CI. And `pithy ui add` checks the
  result rather than assuming it: after writing, it reads the stylesheets actually on disk and reports any
  class the screens render that none of them defines, as `unstyled` under `--json`. Wrote the screens and the
  screens are styled are two claims, and only the first was ever made.

- [#261](https://github.com/pithy-sh/pithy/pull/261) [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c) Thanks [@kingmesal](https://github.com/kingmesal)! - The asset allowlist is derived from every environment's route table, not one
  
  `pithy dev` printed a sign-in URL that landed on the front end's 404. `/__pithy/dev-login` was not in
  `assets.run_worker_first`, so Cloudflare's asset router answered it with the SPA shell and the Worker never
  ran. `pithy ui sync --check` reported `every route reaches the worker` the whole time.
  
  Both halves were doing their job. `@pithy-sh/auth` mounts that route only in a `dev` composition with `CI`
  unset, because it mints an authenticated session with no credential presented — its absence from a shipped
  route table is the security property. And `pithy ui sync` derived the allowlist by composing the Worker once,
  under whatever environment the command happened to run in. That is not a `dev` composition, so the route did
  not exist to be found.
  
  **A Worker has one route table per environment.** The derivation now assembles it once per environment the
  project declares plus `dev`, and takes the union. Any conditionally-mounted route is covered without being
  named — gated on the environment, on a flag, on a capability being composed — so this closes the class rather
  than the one path. Reserving the `/__pithy` prefix wholesale would have fixed the symptom and left
  `--check`'s claim just as false for the next one.
  
  `CI` is deliberately ignored while deriving. `--check` runs in CI and `sync` runs on a laptop; a list that
  differed between them could never be checked. The asymmetry makes it free — an allowlist entry nothing serves
  costs a 404 from the Worker, a missing one costs a 200 with the wrong body.
  
  Production is unchanged: the route is still mounted only in `dev`, and still 404s everywhere else.
  
  Run `pithy ui sync` once. It adds `/__pithy` and `/__pithy/*`, and `--check` fails until you do. A project
  that added those entries by hand can drop the hand edit — the derivation writes them now.

- [#261](https://github.com/pithy-sh/pithy/pull/261) [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c) Thanks [@kingmesal](https://github.com/kingmesal)! - `originFor(environment, domains)` — one answer to "where is this Worker reachable", so no capability asks an adopter to write an origin down.
  
  Every capability that needs a public origin made the adopter type one, so a project with more than one environment wrote production's origin into staging's config. The first adopter's single Worker carried `https://app.pithy.sh` three times, in three capabilities, each wrong for staging in its own way: `auth.baseURL` mailed testers magic links **into production** and let the CSRF gate allow prod while refusing staging's own forms; `email.baseUrl` meant an unsubscribe from a staging test would have unsubscribed that person **in production**; the `payments` Stripe return URLs landed a staging payer **in production**, on an account that had bought nothing. Three capabilities, one mistake, three separate discoveries — because fixing it inside one capability does not stop the next capability asking the same question.
  
  The two halves already existed and nothing composed them. `domainFor` and `baseUrlFor` are now composed once, in `@pithy-sh/core/src/naming/domains`:
  
  ```ts
  const domains = { staging: { … }, prod: { … } };
  const PUBLIC_ORIGIN = originFor(compositionEnvironment() ?? "dev", domains);
  ```
  
  Named for the Worker rather than for whichever capability asked first. The adopter's own version was called `AUTH_BASE_URL`, which is part of why `email` and `payments` kept their literals for days — the constant read as auth's private business when it is the Worker's address.
  
  **The fallback is the load-bearing part.** An environment absent from `domains` is one that is not published, so it resolves to `http://localhost` and to nothing else. That fails closed: a link that goes nowhere, useless rather than harmful. What it replaces fell back to production's origin, which is the only version of this that was actively dangerous. And a *deployed* environment can never keep that fallback, because `pithy deploy` refuses an environment whose config declares no origin — one rule in two halves rather than two rules that happen to agree.
  
  `applyDomains` and `workerAddress` are routed through it, so `vars.BASE_URL` and the origins a Worker's capabilities were configured with are the same function's answer and cannot drift apart.
  
  **`controlplane.issuer` deliberately does not derive**, and the docs say why. It is an identity, not an address: a connection stores the issuer it was created with and verification checks that stored value, so a per-environment issuer would make a connection minted in staging unverifiable in production. That may be the better isolation, but it is a decision about trust rather than about reachability, and a helper whose job is "where am I reachable" must not sweep it up.

- [#275](https://github.com/pithy-sh/pithy/pull/275) [`152c97b`](https://github.com/pithy-sh/pithy/commit/152c97b1f93475416cb80a1e0da5c9a0014e16a7) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add auth` left a project that could not boot.
  
  `auth` composes against `secrets` and `email` — it reads provider credentials and a session secret through one, and sends magic links and OTPs through the other — and `createBackend` has always refused to assemble without them: `Capability "auth" requires the "secrets" capability, which is not composed.` `pithy add` registered neither. So the command reported `Done.`, `pithy doctor` reported a healthy project, and `pithy dev` failed to start. The first five minutes ended on a stack trace from a command that had said it was finished.
  
  **A capability declares what it composes against, and `pithy add` acts on the declaration.** `peerCapabilities` was already in every `pithy.manifest.json`; nothing read it. Not a special case for auth: `payments`, `support`, `storage`, `media` and `turnstile` all declare `secrets`, `testers` declares `email`, and hand-listing them at the command is how the next one gets missed.
  
  They resolve as a **graph**, deepest first — `secrets`, then `email`, then `auth` — because `email` reads a secret at boot, and a plan that echoed the manifest's array would compose them in whatever order it was written in. Each prerequisite is a real `pithy add`: its package, its bindings in every environment stanza, its dev secrets, its own audit event. Their notes come back ahead of the capability's own, so the dev master key `pithy add secrets` mints is still printed exactly once.
  
  **Add, or refuse?** Both, decided by what the run can be asked. A terminal is asked once for the whole cascade. `--with-prerequisites` composes them without asking. Anything else — `--json`, no TTY, an agent — is refused, exit 1, naming the exact commands in the order they must run, with nothing written. Composing something nobody asked for is not a thing to do behind an adopter's back; reporting success on a project that cannot boot is worse.
  
  **`pithy doctor` reports it and fails the exit.** A new `prereqs` line, first in each Worker's block, because it is the only check there that is not drift: a Worker failing it does not start, so every line under it describes a Worker that is down.
  
  **And `pithy add` now applies the migrations it says it runs.** Found while proving the above end to end. `add` re-reads the Worker config it has just written to build the migration registry, and the module cache returned the module from *before* the write — Bun keys it on the resolved path, and neither a query string nor a differently-spelled path busts it. So every `pithy add` reported a clean run and applied nothing, and the Worker that finally booted answered 500 on every route that touched a table. The post-write read now goes through a uniquely-named copy beside the original.
  
  The five-minute path — `pithy init`, `pithy add auth --with-prerequisites`, `pithy dev`, sign in — works end to end, and is covered by tests that spawn the real binary.

- [#277](https://github.com/pithy-sh/pithy/pull/277) [`656ef39`](https://github.com/pithy-sh/pithy/commit/656ef39ec81bcba09197ed02c0186f44b09fe502) Thanks [@kingmesal](https://github.com/kingmesal)! - A capability's schema is one migration, not a chain.
  
  Nothing here has been published — every package is `0.0.0`, `npm view @pithy-sh/core version` is a 404, and the one adopter recreates its dev database in two minutes. A chain buys exactly one thing: walking a database that already holds rows from an old shape to a new one. There is no such database, so the three `0002`s were steps from a shape that never ran to a shape that never shipped, each carrying a second `down` and a second test suite for a history nobody will replay.
  
  `audit`, `media` and `payments` now each carry their whole schema in one migration. The resulting schema is byte-identical to what the chain produced — `CREATE TABLE` text, column ordinals, every index and its column order, read back out of a real D1 before and after. Every assertion the deleted tests made is made against the merged migration, including the tenant column reading back as `null` when nobody states one, and each `down` is tested against a populated database rather than an empty one.
  
  `media`'s migration is parameterized rather than chained: it creates the dedup hash table in both record-store modes and the record table only for `recordStore: 'd1'`, which is what the second migration used to select. Its adopter extension columns are now `0002_extend`, matching what they were always documented as.
  
  `packages/cli/src/migrations/oneMigration.test.ts` states the rule as an invariant — every authored migration numbered `0001`, and no more migrations than a package declares databases — so `@pithy-sh/email`'s legitimate pair of `0001`s passes structurally rather than as a named exception. It skips any package that has been released, and goes quiet on its own the day the first version is cut. `CONTRIBUTING.md` §Migrations says why the rule is safe today and what replaces it after that.
  
  A dev database migrated before this lands has the old keys in its ledger. Recreate it, or `pithy migrate --rollback` first.

- [#286](https://github.com/pithy-sh/pithy/pull/286) [`d597eb3`](https://github.com/pithy-sh/pithy/commit/d597eb3c6f07c8bb47f5c00c19f7402f8327a46d) Thanks [@kingmesal](https://github.com/kingmesal)! - Semver and address normalization are primitives now, and the kit uses them.
  
  The kit exported neither, so the first adopter wrote both. Taken up before publication, when it costs one commit rather than a deprecation.
  
  `@pithy-sh/core/src/semver/semver` is semver §11.4, once: `parseSemver`, `formatSemver`, `compareSemver`, `semverGap`. The four rules that decide a release feed's order are each one line to get wrong quietly — numeric identifiers compare numerically and alphanumerics lexically, a numeric identifier ranks *below* an alphanumeric one, a longer identifier set wins when every shared one is equal, and a stable outranks every prerelease of the same core. Numeric identifiers are compared as digit strings, not through `Number`, because above 2^53 two distinct identifiers round to the same float and `latest` becomes whatever order the rows arrived in.
  
  The CLI's update notifier uses it and stays narrow: `parseVersion` still drops the prerelease, so nobody on the stable channel is nagged about an `rc.1`. Its tests pass unmodified. It now refuses a handful of strings it used to coerce — `1.2.` was `1.2.0` and `01.2.3` was `1.2.3` — none of which a registry ever returns.
  
  `@pithy-sh/core/src/address/address` is the one rule for whether two strings are the same person. It trims and lowercases both halves, and it deliberately does **not** collapse subaddressing or dots, unicode-normalize, convert IDN, or validate — the boundary is written down in `docs/CONVENTIONS.md`, because a normalizer that quietly merges two people is worse than none. `parseAddress` sits beside it for mail headers: unwrap `Ada Lovelace <ada@example.com>`, bound it, refuse anything that is not one address, return it normalized.
  
  Five capabilities compared addresses with five copies of `trim().toLowerCase()`, and a disagreement between them presents as "the suppression list did not work" rather than as anything about addresses. `auth`, `email`, `support`, `testers` and `matchmaking` now route through the primitive. `support`'s `normalizeAddress` and `email`'s `normalizeEmail` are gone; use core's `parseAddress` and `normalizeAddress`.

- [#295](https://github.com/pithy-sh/pithy/pull/295) [`d282ee9`](https://github.com/pithy-sh/pithy/commit/d282ee9088595979b7d830908ac0799ec6a148de) Thanks [@kingmesal](https://github.com/kingmesal)! - The scaffolded SPA router matches path parameters.
  
  `export const path = "/invitations/:token"` now routes, and the value arrives as a typed `params` prop: `ScreenProps<typeof path>` reads the names off the pattern, so `params.tokne` is a compile error and there is no second place to keep the names in step. Identifier-in-path is the ordinary shape for anything arriving by link — an invitation, a password reset, a shared record, an unsubscribe confirmation — and until now every adopter needing one either used a query string or forked a file the kit keeps changing underneath them. `pithy-sh/dashboard` shipped `/invitations?t=<token>`.
  
  Four rules, each decided rather than emergent. A static segment beats a dynamic one at the leftmost segment where two patterns differ in kind, by comparing patterns rather than by whichever glob reached a file first — the previous table was a `Map` keyed on the literal path, so there was no order to get wrong, and adding one silently would have been the wrong way to answer it. Values are decoded once, in the router, after the split, so `%2F` is a slash inside a value; a malformed encoding does not match at all, rather than reaching a screen as raw text or as an empty string. A parameter captures at least one character, so `/invitations/` is not a token. And a pattern matches a path with the same segment count: no wildcards, no optional segments, no nesting.
  
  `routes/pithy/otp.tsx` keeps its `?email=`, and now says why: that URL points at the code-entry screen, the address is a prefill rather than the resource, `/otp` with no email is a valid screen, and an address in a path is PII in every access log along the way.

- [#299](https://github.com/pithy-sh/pithy/pull/299) [`a75a932`](https://github.com/pithy-sh/pithy/commit/a75a932b642026ed146f24bf63914ce6f0d8943f) Thanks [@kingmesal](https://github.com/kingmesal)! - A connection's lifecycle is recorded in the adopter's own trail.
  
  `ControlPlaneAuditActions` declared `connectionRegistered`, `connectionUpdated` and `connectionRemoved` from the day the seam shipped, and nothing emitted any of them. Not an oversight in a handler: those are the writes `pithy dashboard` performs by opening the adopter's D1 directly, so no request reaches their Worker and no route is in a position to record one. An adopter could read a *key* rotation in their trail but not the connection being created or destroyed — the larger event was the invisible one.
  
  The write records itself instead, in `connectionRegistry` rather than at its call sites. That module is already the CLI's only door onto the connections table, so "every CLI write to an adopter's connection row is recorded" now holds by construction. `connect` registers, `connect --update`, `connect --public-key` recovery and `revoke-key` update, `disconnect` removes.
  
  Three things this settles. **Where**: the event goes to a recorder built over the same `DB` handle the row was written through, never a database id resolved a second time — on `dev` those are not the same store. **When**: the row lands first and the event follows; a refused write records nothing, and a failed record cannot unwind a write and does not try. **Who**: not `control-plane`, which means a management client called in and proved it, but the adopter's own operator — named from their Cloudflare token where the command has one, `system` with a note where it does not, `worker` and `version` null because no Worker recorded it.
  
  `createCliAudit` gains an injected-database form for this. With a handle passed in, the Cloudflare pair becomes optional and names the actor rather than finding the database; a union type keeps that from loosening the ordinary case. A project not composing `audit` connects exactly as before.
  
  **A declared action code that nothing emits now fails the build.** `packages/cli/src/ci/auditActions.test.ts` compares every declared audit-action map against its use sites across the tree. It found one more on its first run — `PaymentsAuditActions.webhookUnverified`, so a notification failing its authenticity check throws 401 and records nothing — which is filed as [#296](https://github.com/pithy-sh/pithy/issues/296) and written down as the single exception there.

- [`704f8fa`](https://github.com/pithy-sh/pithy/commit/704f8faf6e94aafe115df7d74ac34b1f868b211f) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy upgrade` counted bindings it had not written, and `pithy doctor` was right to disagree.
  
  Run in sequence, seconds apart, against one tree: `upgrade` said `payments: added 3 bindings` and `git diff apps/board/wrangler.jsonc` showed none of them. `doctor` still reported `PAYMENTS_RECONCILE (workflow) missing from wrangler.jsonc`. Two commands of one CLI disagreeing about a file one of them had just edited, with the failing direction the dangerous one: `upgrade` says done, so a reasonable person deploys a Worker whose reconciliation Workflow has no binding, and finds out at runtime.
  
  Two causes, both fixed at the thing rather than the call site.
  
  **Six capabilities derived their Workflow bindings with `Object.values`, and the job is the map key.** `payments`, `storage`, `support`, `vector`, `testers` and `media` each carried the same four lines, and `createBackend` carried them a seventh time. Dropping `job` and `className` is not cosmetic: the CLI composes a `workflows` entry's deployed name from the job and its `class_name` from the class, refuses to write a partial one because wrangler rejects it, and had no way to say so. `workflowBindings` in `@pithy-sh/core/src/workflow/bindings` is now the one derivation, `Object.entries` where it belongs, and every producer routes through it.
  
  **And the report came from the plan.** `applyBindings` recorded what it *intended* the moment it touched a capability. `appendBinding` now returns what happened — written, present, unsupported, or skipped with a reason — and `upgrade` reports off that. A binding it could not write gets a line of its own, named:
  
  ```
  payments: PAYMENTS_RECONCILE (workflow) not written for dev — PAYMENTS_RECONCILE declares no job.
  ```
  
  The gate that should have caught this was green and structurally unable to fail: it checked workflow bindings for `job` and `className` over `requiredBindings.filter((b) => !b.optional)`, and every affected binding was optional. `optional` answers whether the app may boot without the binding. It says nothing about whether the entry is derivable offline, which is the question that gate asks. It now asks it of every workflow binding, and a sweep over the shipped manifests holds `upgrade`'s report to the file it wrote and to the plan `doctor` reads afterwards.

- [`f103aa5`](https://github.com/pithy-sh/pithy/commit/f103aa55878ad1a191100a2be8dc1683644ff2db) Thanks [@kingmesal](https://github.com/kingmesal)! - Bare `pithy` printed the help and then called it an error.
  
  ```
  $ bun run pithy
  A backend kit for Cloudflare Workers. (pithy v0.0.0)
  
  USAGE pithy init|add|remove|worker|…
  
  No command specified.
  error: script "pithy" exited with code 1
  ```
  
  It answered correctly and then told the user they had done something wrong, twice. Somebody typing `pithy` with no arguments is asking what it does; the command list is the answer, and it is the most common thing anyone types on their first day. Exit 1 breaks `pithy && next`, fails a bare invocation in a CI step, and — under `bun run` — hands the last word to a line that names a script rather than anything the user did.
  
  The rule now, stated once: **a command that names no action is asking what it can do, and being answered is a success.** Bare `pithy` prints the help and exits 0. So does a group with no subcommand — `pithy secrets`, `pithy worker`, all thirteen — because it is the same question one level down. Nothing is printed after the help.
  
  A name that is not a command is a different thing and is unchanged: `pithy nonsense` names what was not recognized, shows the help, and exits non-zero.
  
  Fourteen commands took the failing path, so the rule is not written fourteen times. `dispatch.ts` answers before citty parses, because citty cannot be told otherwise — `runCommand` throws `E_NO_COMMAND` for the root and for every group, and `runMain` catches every `CLIError` into usage, the message, and `process.exit(1)`. Adding a `run` to each group would also have been subtly wrong: citty runs a parent's `run` after dispatching to a subcommand, so each would have needed to know whether it had been dispatched through. A group added next year inherits the rule with nothing to remember, and the gate checks it over every group the root declares rather than over the two the report happened to name.

- [`a56209d`](https://github.com/pithy-sh/pithy/commit/a56209d73d0756f497edc20cd21c44007bf1719c) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy env` reported a working local environment as three-quarters unprovisioned.
  
  ```
  dev  local
    worker  dash-board
    SECRETS (d1)  not provisioned
    DB (d1)  not provisioned
    EMAIL_SUPPRESSIONS (d1)  not provisioned
  ```
  
  That environment was running, migrated and seeded. The fact was right — there is no remote `dash-dev-db` — and the presentation was wrong, because a local environment is not supposed to have one. Miniflare serves D1 from the binding declaration, with state under `.wrangler/state/v3/d1`, and `pithy dev` works precisely because no Cloudflare resource is involved. The command printed `dev  local` one line above and then evaluated that environment against a remote standard it had just said did not apply.
  
  The cost is not cosmetic. `pithy env` is the inventory read before provisioning and after; if a third of it is always red for an environment that is fine, the reflex becomes to skim past red, and that is the reflex you least want when reading it against production.
  
  **A check that cannot fail meaningfully for an environment is not run against it.** A binding with no id now reads `local` in a local environment and `not provisioned` only in a deployed one — deliberately different words, because sharing them is what made the real action item weaker. A local environment that *does* name a real id still shows it: pointing dev at a remote database is a thing an adopter may do, and the id is the true and useful thing to print.
  
  **Localness is a property of the report, not a guess about the name.** `environments[].local` is set where it is known for a structural reason — the top-level wrangler stanza *is* the local environment, which is why `DeclaredEnvironments` refuses to let a project declare `dev` — and `--json` carries it. Keying a fix off the string `dev` at the render layer would have re-encoded the same guess one layer down, and every consumer would have had to make it again.
  
  The disagreement with `pithy doctor` was entirely on this side: `doctor` reported the same tree healthy because it never evaluates provisioning at all — its `bindings` check is about whether a Worker *declares* what a capability requires. There was nothing to relax there, and a standard to stop applying here.

- [`08c317c`](https://github.com/pithy-sh/pithy/commit/08c317cd8b897be5e744c7d3483f4126f67b3b8a) Thanks [@kingmesal](https://github.com/kingmesal)! - Provisioning stopped to ask a human to generate random bytes.
  
  `pithy provision --env staging --yes` created three databases and then printed three `pithy secrets create` commands. `--yes` had been passed. Each of those commands generates a random string; there is no decision in one.
  
  The declaration was already there. A registry entry's `devValue` says whether a value is *arbitrary* — nothing outside the project has to agree with it — and that is a fact about the value, not about the environment. A session signing key is arbitrary in production for exactly the reason it is arbitrary on a laptop. Only local dev ever read the field.
  
  Every environment reads it now. `pithy provision --env`, `pithy provision --feature` and `pithy secrets provision` create each declared-mintable `cf-secrets-store` secret and bind it in the same pass. `pithy feature` therefore stands up an environment with no follow-up commands, which is what it always said it did.
  
  The limits are as deliberate as the change. Absence is checked first, always — an existing value is never replaced, because replacing a key-encryption key orphans everything sealed under it, and that is rotation rather than provisioning. A secret with no declaration stays a question for the human who can answer it: a generated value there authenticates against nothing and hides a real gap behind one that looks filled in. Nothing minted is printed, logged, or put in an audit event; the trail records that a secret was created and which entry it went to. Only the Secrets Store backend, because it answers *does this exist* authoritatively, and "never regenerate" has to be checkable.
  
  Ask `isMintableSecret` rather than reading `devValue`, so the day that field is renamed there is one site to correct.

- [`0f912a2`](https://github.com/pithy-sh/pithy/commit/0f912a2677ea731d16659cf6d3f5e98b11d3c53f) Thanks [@kingmesal](https://github.com/kingmesal)! - A malformed secret was reported as absent, and the suggested remedy did nothing.
  
  `No SECRETS_ENCRYPTION_KEYS recorded. Run pithy add secrets.` said "absent" about a key that was there and failed its schema — and the command it named then returned without doing anything, because a key was already present. Three states collapsed into that one sentence: no project name, an unreadable file, and a stated value that will not read. Two investigations died in the third one, and one of them produced a work plan built on a refuted premise.
  
  **The reader no longer swallows what it read.** `statedMasterKey` answers with the value, with nothing, or with the sentence saying why — a type with a slot for each, instead of `string | undefined` and a bare `catch {}`. Nothing new is written: `requireProjectName`, `readDevSecretsSource`, `loadDevSecrets` and `storedSecretValue` each already named the secret, the file and the fix, and the defect was a `catch` throwing four good messages away. "Not recorded" is a claim about the file, and it is now made only when the file makes no claim.
  
  **`pithy doctor` judges what a stated value is, not that it is there.** `Object.hasOwn` was the entire check, so a value violating its own registry schema passed doctor and failed the next seed — the one command whose job that is. It is checked through the seeder's own `storedSecretValue`, so the two cannot come to two answers, reported apart from `missing`, and counted a fault. A file that will not parse now carries the loader's sentence rather than "run pithy seed to see which secret and why", which spent a round trip re-deriving what the run already knew.
  
  **The envelope parser rejects a non-envelope instead of stripping it into one.** `DevSecretEnvelope` accepted any object carrying `currentVersion` and `versions` and dropped the rest — so an `EncryptionConfig`, a structural superset of an envelope, parsed as one, lost `lastRotatedAt`, and left a base64 string where a nested object belongs. The failure then surfaced three frames later talking about version `"1"`. It is strict now, and the error says what was found: which keys, or which type. Keys and types only — the file holds OAuth client secrets.
  
  `sentenceOf` in `@pithy-sh/core` is where the two reporters get their one sentence from — a caught error's message and its `action`, never its `detail`. Both of them had grown a copy of it, and a three-line helper in two files is a helper that drifts.
  
  The format's guarantee is unchanged and is the reason for all three: the outer object is always the envelope. `SECRETS_ENCRYPTION_KEYS` carries a full envelope in the file like every other secret, and its binding carries the bare `EncryptionConfig`. That is `bootstrap`, it is correct, and nothing here alters it.

- [`973d79f`](https://github.com/pithy-sh/pithy/commit/973d79ffbd0f79ff63a2055fd41d44c4529f0a6d) Thanks [@kingmesal](https://github.com/kingmesal)! - The minter that could never fire, and the two contracts it broke on the way.
  
  **It had no input.** [#321](https://github.com/pithy-sh/pithy/issues/321) gated minting on two predicates at once: the secret gets a `secrets_store_secrets` binding, so `backend === "cf-secrets-store"`; and its value is arbitrary, so `devValue` is declared. The intersection is empty across everything the kit ships. Both store-backed secrets are ones no random string can satisfy — `SECRETS_ENCRYPTION_KEYS` is an `EncryptionConfig` the master-key provisioner writes, `CLOUDFLARE_API_TOKEN` is issued by Cloudflare — and both secrets that declare an arbitrary value are `d1`: the auth session secret and the email link-signing key. So provisioning went on printing `pithy secrets create` for exactly the two secrets the change was filed about, and its tests passed because each of them built a registry out of literals rather than reading one the kit ships.
  
  Minting now covers `d1` too, and the reason it was excluded is answered rather than overruled. The exclusion was about authority: the Secrets Store answers *does this exist*, which is what makes never-regenerate checkable, and the CLI cannot ask the same of a `d1` secret because its value is sealed under a master key that never leaves the manager Worker. So the question moves to whoever can answer it. `runWriteSecret` gains an `ensure` mode — write only when the name is absent — and the manager makes that decision one store read away from the write it is atomic with. That is a stronger guarantee than a caller-side read followed by a write, which is a race. It is deliberately not the `create`-then-`update` upsert the storage, turnstile and media provisioners use: that is right for a credential just obtained from a third party, and exactly wrong for a minted one, because it would replace a live key on every run. A `global` secret is minted once and fanned out unchanged; an `environment` secret is minted afresh for each, so a staging session key never signs a prod session.
  
  **A gate that reads the registries the kit actually ships.** `mintCoverage.test.ts` runs every creator the CLI has over auth's, email's, the secrets capability's and the manager's own registries, and fails naming any secret the kit calls arbitrary that nothing can produce. A test that builds its own registry cannot see this, which is how it was missed.
  
  **The minter ignored `bootstrap`.** It wrote an encoded `{ currentVersion, versions }` envelope unconditionally. A bootstrap secret's binding carries its current value verbatim — it is what the envelope decoder needs in order to exist, so it cannot arrive in a form whose reading depends on it — and `defineSecretRegistry` admits exactly the entry that reaches this: bootstrap must be `cf-secrets-store`, which is the only backend the minter handles. A Worker bound to such an entry fails at its first read with the binding plainly present. `bindingValue()` already owned that rule for `.dev.vars`; it now lives in `@pithy-sh/secrets/src/bindingValue` rather than under `dev/`, because it was never a dev rule, and the minter calls it instead of restating it. A rule restated at a second site is a rule that will diverge.
  
  **`mintDevValue` said it was never for production, and had been for four releases.** [#321](https://github.com/pithy-sh/pithy/issues/321) made it the sole producer of key material written into a real account's Secrets Store and into a deployed environment's secrets D1. The function is now `mintSecretValue`, in `mintValue.ts`, and says what it is for; the requirement that it draw from `crypto.getRandomValues` is stated where it governs production keys rather than where it governed a laptop. What limits it is the declaration, not the environment — an entry carries a mintable value only when nothing outside the project validates one, which is as true in prod as on a laptop.

- [`fe8fcde`](https://github.com/pithy-sh/pithy/commit/fe8fcde772575edf45b5d1afe78e1ce16d839675) Thanks [@kingmesal](https://github.com/kingmesal)! - Refuse a split global secret with a remedy that exists, and report what a half-finished fan-out wrote.
  
  `mintDeclaredSecrets` finds a `global` secret in some environments and not others, and refuses rather than completing the split with a second value. That lockstep was right. Two things around it were not.
  
  The refusal offered a repair no command can perform. It read *"give the others the same value with `pithy secrets create`"*, and for the secrets this creates nobody can: they are `d1`, 256 bits of `crypto.getRandomValues`, sealed under a master key that never leaves the manager Worker. There is no way to read the value back out of the environment that holds it, so an operator reaching for the first branch found no first step. It now names the one remedy that works — remove the secret everywhere with `pithy secrets rm`, then run again — and says plainly what that costs: a live signing key destroyed, and everything signed by it stops verifying.
  
  The report was assembled after the delivery loop, so any throw inside it took the whole record with it. A fan-out that wrote staging and then lost prod left staging holding a brand-new signing key and told the operator nothing was created. The entry now enters the report on the first write that lands and grows one environment at a time, and whatever a run wrote rides out on the error that ended it — carried, never replacing it, so the failure an operator has to read is unchanged. `pithy secrets provision` prints what landed before the failure, in both the human output and `--json`, and still exits 1.
  
  Fixes [#324](https://github.com/pithy-sh/pithy/issues/324).

- [`67a367b`](https://github.com/pithy-sh/pithy/commit/67a367bb1a52e9120b86f4947e9e4c43451d54e8) Thanks [@kingmesal](https://github.com/kingmesal)! - Three faults the doctor and the store found and did not say.
  
  **`--json` carries every fault the human report prints.** `devSecrets.unreadable` became the loader's sentence rather than a boolean, and the projection passed it through unchanged — so a CI script gating on `unreadable === true` stopped firing and read a broken secrets file as healthy. Silently, because a non-empty string is not `false`, it is merely not `true`. `malformed` and `bootstrapMissing` were not in the payload at all, and `malformed` is the one that flips the verdict. All three are there now, beside a `healthy` boolean computed from the same function the text report draws its fault line from. A consumer gates on one field, and the next fault class added needs no consumer to be updated.
  
  **A file that states a master key which will not read ends the open, whatever an older home holds.** The file's sentence was read only when no key was found anywhere, so a project with a malformed `SECRETS_ENCRYPTION_KEYS` in `secrets.jsonc` and a valid one in an older `.dev.vars` opened under the older key without a word. That is not a lost message: this file is what every Worker's `.dev.vars` is generated from, so the next seed encrypted rows under a key the running Worker is never handed, and the only symptom was a decrypt failure three commands later. "The file will not answer" and "there is no file to ask" are two fields now, and only the first is authoritative — a project with no name has stated nothing, so its older homes are still read.
  
  **A keyspace given a single value is a fault, and doctor says so.** `pithy seed` throws `Secret '<name>' … is a keyspace, not a single value.` on exactly that input; `pithy doctor` skipped every keyed entry before the file was consulted, so the one file the seeder hard-fails on was a file doctor called green. The refusal is one function now, thrown by the seeder and quoted by doctor, so the two cannot come to two wordings of one rule.
  
  The promise that a green report means the next `pithy seed` works is asserted as that implication now, over a corpus of files, rather than one case per fault somebody thought of. A promise checked case by case is only ever as true as the list — which is how a keyspace stayed off it.

- [`b0275f0`](https://github.com/pithy-sh/pithy/commit/b0275f0fef37a3c6434df108958c1e2a2bc9ee1e) Thanks [@kingmesal](https://github.com/kingmesal)! - A global secret cannot be narrowed to one environment, and a fan-out that dies says what it wrote.
  
  `pithy secrets update <global> --env staging` used to widen silently: `--env` was resolved to the
  canonical environment before anything could refuse it, and the write went to every environment
  including prod. It is refused now, before dispatch, with nothing sent — the re-run without `--env` is
  the confirmation, and no flag skips it. `rm` gets the same answer, where it matters more.
  
  The rule has one owner. `secretWriteTargets` decides where a write may land; `resolveWriteTargets`
  stays the routing table underneath it and holds no policy. `dispatchSecretWrite` and
  `mintDeclaredSecrets` both ask the rule, and a gate over the source fails the build on any shipped
  module that reaches the table directly — the state this found, where each caller held a
  cross-environment invariant on its own.
  
  Complete-or-revert is not offered, because it does not exist: each environment is a separate Workflow
  in a separate Worker, and a compensating write is itself a Workflow that can fail. So the fan-out
  reports instead. `dispatchSecretWrite` grew the environments it wrote one at a time and lost all of
  them to a throw; they now ride out on the error, reach the failure audit, and are printed before the
  error with `"interrupted": true` under `--json`. The mechanism is `partialWriteReport`, shared with the
  minting path rather than copied from it.

- [`2d014a2`](https://github.com/pithy-sh/pithy/commit/2d014a29940281261a79deaba2d24a61339e3d80) Thanks [@kingmesal](https://github.com/kingmesal)! - Nine gates were green and could not fail. Each is now planted against and watched failing.
  
  They are one class, not nine bugs. A census of every test claiming a repo-wide or capability-wide invariant found eight shapes, and the two most common are the same mistake at different altitudes: a check derived from its own subject, and a set under test computed by calling the function under test. The taxonomy is written down in `packages/cli/src/ci/sweepPopulation.test.ts`, where the next gate author will meet it.
  
  **auth and support declare admin routes and asserted only one direction.** Five capabilities assert both. A route mounted with `requireControlPlane` and never declared was invisible to `missingAdminRoutes`, so a management surface could grow without ever reaching the manifest a client dispatches from. Both now probe the router with a credential-free request and hold the set that answers `controlplane/not_connected` against what the manifest declares — method and path, read from behavior rather than from the declaration under test.
  
  **payments pinned its route table by path.** `POST /payments/admin/purchases` beside the read was a write nobody declared and this file could not see: the path was already in the set, and a set does not count. Pinned by method and path now, as email's has been.
  
  **The store-backed-secret scan could not see a hyphenated, quoted or standalone declaration.** It found one of the two the kit ships and its anti-vacuity guard was `> 0`. It is driven off a text count now, every declaration must be named, and a shape the extractor cannot read raises instead of vanishing.
  
  **The mint-coverage gate named four registries and said it read them all.** Eight ship. The list is held against a scan of the packages, so a ninth `defineSecretRegistry` fails until somebody says what creates its arbitrary secrets.
  
  **The schema-description sweep walked object fields and stopped.** An object inside an array, an optional, a record or a union member was never reached. It follows every container Zod has, a kind it does not know throws rather than passing as a leaf, and it counts what it swept.
  
  **`requiredBindings` quantified fifteen manifests it never asserted it had.** With an empty walk the file collapses from 36 tests to 6 and stays green.
  
  **The core Worker-safety scan saw only `node:` specifiers**, with a floor of 20 against 104 modules. `import { createHash } from "crypto"` is a Node builtin and was invisible. Stated positively now: every specifier is relative or a declared dependency.
  
  **The one-printer JSONC gate matched two spellings of a write verb.** `writeFileSync` was not one of them. The write half is gone; what is checked is who can reach `comment-json`'s `stringify` at all.
  
  **The contract module's "no timer, no fetch, nothing from node" was four literals.** `setInterval` was not among them. The imports are an allowlist and the forbidden ambient names are the runtime's own globals, so the list cannot come out shorter than the rule.
  
  And a gate over the gates: every package-wide `import.meta.glob` sweep is partitioned into the ones that assert their population and the seventeen that do not. A new sweep is in neither list and fails there.

- [`8eaea90`](https://github.com/pithy-sh/pithy/commit/8eaea90d1a35fd295733f8d33a04b4ce44119211) Thanks [@kingmesal](https://github.com/kingmesal)! - A resumed email batch dates its work by the pass, and its heartbeat still beats.
  
  `EmailSendWorkflow.run` read one clock in the driver body and gave it two jobs. A Workflow does not resume inside the step it died in — it re-executes the body from the top and serves every completed step from the journal — so a batch that backed off and resumed dated its remaining jobs, and the expiry of every tracked link in them, by the resume. A batch interrupted overnight promised half its recipients a link a day shorter than the other half.
  
  `SendDeps.now` is two fields now, because it was answering two questions with opposite lifetimes.
  
  `passStartedAt` is journalled in a `pass-instant` step and stable across a resume. It dates the work: `sentAt`, the redaction stamp, the events, and every link expiry. A link minted on the resumed half expires from the pass rather than from the mint — two people in one batch are promised the same window, and which attempt happened to render their message is not something they can see.
  
  `heartbeatAt` is a thunk, read fresh on every patch, and never journalled. **This is the half that had to be got right.** `updatedAt` is not a stamp: it is the scheduler's only evidence that a `sending` job is still being worked on, and `runScheduler` claims and re-drives anything older than `stuckMs` on the assumption its dispatch died. Journalling it makes a batch that resumes past that window report the job it is actively retrying as stranded — so the next tick starts a second send Workflow against it, and since `runSend` short-circuits only a job already `sent`, both attempts render and both call `send`. One person, two emails. A sweep journalled the single `now` and was reverted for exactly that; the test suite now drives it, with a real scheduler tick over a real resume, and a vacuity check that the detector still catches a batch that really did die.
  
  The Workflow's body moved to `workflows/sendBatch.ts` as `runSendBatch`, taking a structural step runner the way `reconcilePayments` and `runAtRestKeyRotation` take theirs. `worker.ts` imports `cloudflare:workers`, so nothing inside it could be exercised without deploying it — and every property worth proving here is a property of a resume.
  
  With this the driver-determinism gate's known-exceptions list is empty. It held three sites; [#327](https://github.com/pithy-sh/pithy/issues/327), [#328](https://github.com/pithy-sh/pithy/issues/328) and [#329](https://github.com/pithy-sh/pithy/issues/329) are all closed, and the gate now asserts against an empty set.

- [`fe88615`](https://github.com/pithy-sh/pithy/commit/fe88615679a85b30e4181a92dad42213b789f6ae) Thanks [@kingmesal](https://github.com/kingmesal)! - A testers pass that crosses midnight files every cohort under one day.
  
  `TestersDailyWorkflow.run` read its clock in the driver body, and that clock decides the day key every snapshot is written under. A Workflow does not resume inside the step it died in — it re-executes the body from the top and serves every completed step from the journal — so a pass that began at 23:58 and resumed at 00:05 filed its remaining cohorts under the next day. One run, two rows of a series, and nothing later corrects it: the darkness histogram cannot be recomputed after the fact.
  
  The instant is journalled in a `pass-instant` step now, so a straddling pass belongs to the day it began — the day it sampled activity on.
  
  **The nudge clock is deliberately left alone, and now has a module and a test saying so.** `enqueueEmail` writes the instant it is given as an email job's `createdAt`, and the email scheduler re-drives any `pending` job older than `graceMs` on the assumption its dispatch died. A nudge stamped with an instant the pass read an hour ago is born already past that cutoff, so the next tick claims it and starts a second send Workflow against the one the enqueue just dispatched — a double-send. That seam moved to `nudge/enqueueSeam.ts`, takes its clock as a thunk it reads per nudge, and is held there by a test that drives a real scheduler tick over both stampings. Day key stable, enqueue fresh.
  
  The Workflow's body moved to `workflows/pass.ts` as `runDurableDailyPass`, taking a structural step runner the way `reconcilePayments` and `runAtRestKeyRotation` take theirs. `worker.ts` imports `cloudflare:workers`, so nothing inside it can be exercised without deploying it — and every property worth proving about this body is a property of a resume.

- [`fcc9ec6`](https://github.com/pithy-sh/pithy/commit/fcc9ec62ffa122784fd423b275b8253a1ed9ad34) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy valueOf` crashed. `pithy constructor` succeeded, silently, having done nothing.
  
  ```
  $ pithy valueOf
  TypeError: undefined is not an object (evaluating 'value()')
  Bun v1.3.14 (Linux x64)
  
  $ pithy constructor ; echo $?
  0
  ```
  
  Every `subCommands` is an object literal, and citty resolves a name with `name in subCommands` and calls the value when it is a function. So `Object.prototype` was a member of every lookup at every level of the tree: `valueOf` and `hasOwnProperty` were called with no receiver and died on a raw `TypeError` under a crash banner, and `constructor` was called, returned `{}`, and was taken for a command definition with nothing to run.
  
  Neither name is a command, and there is already a path for a name that is not a command — `pithy nonsense` names it, shows the help, and exits non-zero. Each `subCommands` record is now copied onto a null prototype on its way to citty, so an inherited name resolves to nothing and takes that path. Done once for the whole tree rather than at the twenty-six `defineCommand` calls, for the same reason the usage rule is: a group added next year inherits it with nothing to remember. Laziness survives — a subcommand thunk is wrapped, never called.

- [`fcd26f2`](https://github.com/pithy-sh/pithy/commit/fcd26f21c306fed71fcb4ef22579a58bb6288246) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy env` said `local` where it meant "Miniflare is fine with this, and a bare deploy is not gated on it".
  
  [#320](https://github.com/pithy-sh/pithy/issues/320) was right that an id-less binding in the top-level stanza is not a deficiency: Miniflare serves D1 from the binding declaration, and `pithy dev` works because no Cloudflare resource is involved. But that stanza has a second job. A bare `pithy deploy` — `wrangler deploy` with no `--env` — ships it to Cloudflare, and it is the one deploy path with no `assertEnvironmentProvisioned` in front of it. Every `--env` deploy is refused before a binding with no id reaches wrangler ([#240](https://github.com/pithy-sh/pithy/issues/240)); this one is not.
  
  So one word stood as the whole answer, and an operator reading `pithy env` before a deploy read it as *nothing to provision here*. The stanza now says the other half itself:
  
  ```
  dev  local
    worker  dash-board
    DB (d1)  local
    Miniflare needs no id. A bare pithy deploy ships this stanza, and nothing gates it on one.
  ```
  
  Once per stanza, because it is a fact about the stanza and not about each binding. And only where it is a fact: a local environment whose bindings all carry ids says nothing, and a deployed one already says `not provisioned`, which is the action item. A line under every environment would be the wallpaper [#320](https://github.com/pithy-sh/pithy/issues/320) removed.

- [`88e5a0a`](https://github.com/pithy-sh/pithy/commit/88e5a0a47412d19727ad44fa058d404a60689587) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy provision --feature` states the shortfall instead of naming a command that does nothing.
  
  Both modes defer the same `d1` secrets — they are sealed under a master key inside an environment's
  secrets manager, and provisioning runs before the managers are deployed. Both were then told to run
  `pithy secrets provision`. That command spans the environments the project *declares*, deploying a
  manager into each; a branch is not declared and gets no manager, deliberately, so running it from a
  feature worktree does nothing. An operator spent a command and learned nothing, which is the dead end
  this area exists to remove.
  
  `--env` is unchanged. `--feature` now says that a branch gets no manager, that no command creates these
  for one, and that the environment comes up without them. No remedy is invented: every route to one was
  checked, and each is either the per-branch manager [#241](https://github.com/pithy-sh/pithy/issues/241) refused or a second writer for a store whose
  whole premise is that only the manager writes it.
  
  `--json` carries the distinction as `pendingSecretsRemedy` — the command, or `null`. A pipeline branches
  on that rather than on the mode. The advice is chosen by a record total over the provisioning modes, so
  a third mode fails the build rather than inheriting whichever branch came first.

- [`d0e1744`](https://github.com/pithy-sh/pithy/commit/d0e1744f75cd0520252d36efb7309875fe678327) Thanks [@kingmesal](https://github.com/kingmesal)! - No Workflow driver body reads a clock or a random source outside a step, and a gate over every shipped Workflow says so.
  
  A Cloudflare Workflow does not resume inside the step it died in. It re-executes the driver from the top and serves every completed step from the journal, so anything the body computes answers differently on the second attempt. [#328](https://github.com/pithy-sh/pithy/issues/328) moved payments' run id into a step for exactly that reason and left `const now = deps.now()` on the line above it — the same defect, one field over, in the fix for it. `startedAt` was therefore recomputed on resume, and a run interrupted at nine and resumed at three recorded a start six hours **after** the repairs its own id is stamped on. The runs table exists to answer "when did this pass run and what did it fix", and its answer was a row that began after its own work.
  
  The id and the clock are minted together in one `start-run` step now (which replaces `mint-run-id`), as epoch milliseconds, because a journal round-trips JSON. Proved by driving a real interrupt-and-resume with a clock that moves six hours, and asserted over the work rather than over a constant: no row the run repaired was written before the run says it started.
  
  The sweep found three more, in three capabilities. `TestersDailyWorkflow` read `new Date()` in its body, and `now` decides the day key every snapshot is written under — a pass that began at 23:50 and resumed after midnight wrote the cohorts it had finished under yesterday and the rest under today, and the darkness histogram cannot be recomputed after the fact. `EmailSendWorkflow` read its clock a frame down, inside `buildSendDeps`, so a batch resumed the next day dated its remaining jobs and every link expiry with it. `runAtRestKeyRotation` read one for the key version it stamps. All three are journalled. Leaderboard's `RankRefreshWorkflow` already did this correctly and is what the others now look like.
  
  The gate is `packages/cli/src/ci/workflowDrivers.ts`, and it states where a value may be produced rather than listing the ways to produce one: **a driver body may not evaluate a nullary call or a nullary construction.** A call with no arguments cannot compute its answer from its input, so the answer came from outside the program — which closes over `Date.now()`, `new Date()`, `crypto.randomUUID()`, `performance.now()`, the injected `deps.now()` that no list of global names could have caught, and the sixth spelling nobody has written yet. A function-like node is a definition rather than an evaluation, so `now: () => new Date()` handed to a step stays legal and a `step.do` callback needs no special case; a call into the module's own functions is followed, which is how email's clock was found.
  
  The population is discovered, never declared: every class extending `WorkflowEntrypoint`, plus every function taking a step runner — itself recognized by shape, as any interface whose one member is `do(name, callback)`. Fourteen Workflows and four delegates, asserted exactly and cross-checked against the `className` every `WorkflowSpec` declares, which is a second enumeration maintained for an unrelated reason. Three of the fourteen do not live under `src/workflows/`, so a gate that had globbed that directory would have covered eleven and reported itself green — pithy-sh/pithy#326 finding 4, avoided by asserting the set rather than a floor. Each of the four defects was planted back into the real tree and named with its file, line, driver and expression; a fifteenth Workflow was planted and the population assertion failed on it.

- [`de57027`](https://github.com/pithy-sh/pithy/commit/de57027baf1d17e3554ba7da0821224fc2457bb1) Thanks [@kingmesal](https://github.com/kingmesal)! - Give `action` an audience, and enforce it where the boundary already is.
  
  `PithyError` classified two of its three text fields. `message` was safe to expose, `detail` was stripped by the HTTP codec, and `action` was neither — so it went to the browser with everything else. Read the ones the kit ships and what it is becomes unmistakable: `Run \`pithy vector provision\``, `Bind a D1 database named DB in wrangler.jsonc`, `Set \`name\` in pithy.config.ts`, `Take the ${rail} credentials from <provider console> and set them with \`pithy secrets set\``. That is a sentence for somebody with the project checked out, and it was being handed to whoever tripped the error.
  
  **`action` is operator-facing.** It now sits beside `detail` on `ErrorPayload` and is absent from `PublicErrorPayload`, so the wire shape has no such key to fill — the strip is a property of the schema, per code and without exception, for an adopter's own codes exactly as for the kit's. A remedy the *caller* needs has always had a field: `message`.
  
  The operator's surfaces keep it. `renderTerminal` is unchanged, and the CLI's `--json` error line now encodes through `operatorError` rather than through the HTTP codec — both drop `detail`, but they drop it for different readers, and whoever ran the command is the person who can act on a wrangler binding.
  
  Two remedies that a caller genuinely needed moved to `message`, where they are said in the open rather than carried by a field nobody had classified. Storage now answers a half-finished multipart upload with the route that resumes it, and the dev-login page — which registers only in a `dev` composition outside CI, so its browser is the developer's own — still names `pithy seed`.
  
  Also: `<config>/cloudflare.json` promised that another tenant's key is "read and written back untouched" and silently deleted a `__proto__` one. `JSON.parse` gives it an own property, the parse skips it while rebuilding the object, and the write puts back what it was handed. The read-modify-write now refuses that document rather than quietly dropping the key from a file holding a live API token.

- [`bb5f461`](https://github.com/pithy-sh/pithy/commit/bb5f461cca2ad7f3b1eda3abe2cd0bbbcbfdec21) Thanks [@kingmesal](https://github.com/kingmesal)! - `<config>/cloudflare.json` no longer deletes a `__proto__` key while promising it would not.
  
  The schema's `catchall` says another tenant's key is "read and written back untouched", and for one key that was never true. `JSON.parse` gives `__proto__` an own property, because it must; Zod skips that key while building the object it returns, for the same reason; the read-modify-write then puts back what it was handed. Measured: the document states the key, the parse result does not, and nothing is reported in between.
  
  Refused rather than preserved, on `@pithy-sh/core`'s `statesNoVanishingKey` and in front of the parse, where a key that has already vanished can still be seen. `__proto__` is not a name a future tenant will be called, and this file holds a live Cloudflare API token — a key deleted in silence there is not something to shrug at. A malformed document keeps its existing answer, which is a different failure with a different cost.

- [`a3ef4c9`](https://github.com/pithy-sh/pithy/commit/a3ef4c94d9cd73368fc85dca70785b8ef7b9e551) Thanks [@kingmesal](https://github.com/kingmesal)! - `bun install` left the CLI entrypoint world-writable.
  
  `packages/cli/src/bin.ts` came out of every install at `0777`. `pithy` is the only `bin` in the workspace, `tooling/browser-scopes` depends on `@pithy-sh/cli`, and bun links a workspace bin by symlinking `node_modules/.bin/pithy` straight at the source file — then makes the target executable with a mode nobody chose. `rwxrwxrwx` on the program that reads an adopter's dev secrets and holds their Cloudflare credentials: any local account could rewrite it, and the next `pithy` the user ran was whatever that account wrote. git recorded the file `100644`, so it also reported a mode change in every worktree from the moment it was cut — six of thirteen on one machine at once, and a tree that is dirty by default is how an unrelated change gets swept into somebody's commit.
  
  The exec bit is wanted. `bin.ts` opens `#!/usr/bin/env bun`, and bun's workspace link points at the source rather than at a shim, so `./node_modules/.bin/pithy` is `Permission denied` without it. So git now records `100755`, and the repo root's `postinstall` narrows what the install widened: the same command that breaks the mode repairs it, which is why a worktree already carrying the change is fixed by re-running `bun install` rather than by hand.
  
  The rule is stated once, in `src/ci/fileModes.ts`, and gated in `src/ci/fileModes.test.ts` over everything git tracks or the tree holds unignored. No file is world-writable, none carries setuid, setgid or sticky, the exec bits agree with what git records, and a file git records executable is not group-writable either — the three programs something else runs by path land at `0755`. Group-write is permitted elsewhere because `git checkout` writes `0664` under a `0002` umask, and a gate red on files git itself just wrote is a gate muted within a day. A mode git records that this rule has no sentence about throws rather than being skipped.

- [`a2a6e83`](https://github.com/pithy-sh/pithy/commit/a2a6e832b2fde486dc1dfd3fe1e47189d7b872c4) Thanks [@kingmesal](https://github.com/kingmesal)! - A successful rotation records a rotation, whichever path ran it.
  
  `pithy secrets rotate` dispatched an ordinary `update`, and an update is not an event the write core can name — so nothing advanced `lastRotatedAt`, the secret reported **overdue** permanently, and rotating again did not help because the next rotation was also an update. The same act performed from a control-plane client recorded correctly. Two paths to one act, disagreeing about whether the act happened, and an operator rotating on the command line during an incident told by the product that they did not.
  
  `rotateSecretValue` now takes a `RotationLedger` as a **required** argument and brackets the run with it: refuse, open the row, produce once, store with retries, close the row. Required because an optional one is the one a caller forgets, which is exactly how this happened. The row opens before the roll, so a rotator that never returns still leaves an `in_progress` trace; it opens only after every refusal, so a rotation that never started writes no history.
  
  Two implementations of one seam, because there are two kinds of caller and only one holds the database. `trackerRotationLedger` writes the table directly, for anything running inside an environment. `dispatchedRotationLedger` reaches the same table through the manager write-Workflow, which is how the CLI writes anything — two new dispatch modes, `rotation-open` and `rotation-close`, answered by `runWriteWorkflow`. Both compose the closing verdict the same way, per environment: a fan-out that reached staging and stranded prod closes `success` in one ledger and `failed` in the other.
  
  A first write and a rotation stay different events. `recordBaseline` keeps writing `trigger: baseline` on the create branch, a rotation writes `manual` with an actor, and `pithy secrets update` records neither — inferring a rotation from a write would let a typo fix advance a freshness clock nobody rotated.
  
  Bookkeeping never blocks the act: a ledger that cannot be reached costs the row, not the rotation. A close carries a reason **code**, never free text, so the failure sentence is composed inside the Worker and no shape crossing the wire could carry a value.

- [`441cc56`](https://github.com/pithy-sh/pithy/commit/441cc56be62c067efc83b46ec93d78c0ef6e24c3) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy ui add --auth` now seeds the gate that catches the Turnstile action drifting, not just the widget it drifts in.
  
  The action label is one contract with two ends. `[#377](https://github.com/pithy-sh/pithy/issues/377)` made the projection the single statement of it and had `src/turnstile.tsx` render `turnstileConfig.action`, and it proved that with a test — in `packages/ui-react/src/`. So the corrected widget shipped to adopters and the gate stayed here. The template's whole risk is that it can be retyped, it is an adopter-owned file the kit only seeds, and the kit cannot stop the retyping. That is exactly why the gate has to travel with it.
  
  **The failure is invisible in every environment an adopter runs before production.** Cloudflare's always-pass test secret answers siteverify with no `action` field at all, and `[#374](https://github.com/pithy-sh/pithy/issues/374)` made the gate accept exactly that in dev and staging. A drift is caught first in production, where it refuses every sign-in with a 403 saying the challenge failed — pointing the reader at the sitekey, the secret and the widget, in that order, none of which is wrong. The adopter most likely to hit it was the one least equipped to recognize it.
  
  `templates/src/turnstile.test.tsx` mocks `src/pithy-config.tsx` with an action that is deliberately not a real one, renders the widget against a stubbed `window.turnstile.render`, and asserts it carried the canary. **It cannot pass against a literal** — asserting the real action would pass against the very bug it exists to catch — and it derives nothing from its subject: the expected value is invented in the test file and reachable from nowhere else. A sitekey canary beside it fails as loudly when a mock never took effect as when the widget ignored it, and one assertion refuses the canary degenerating onto a real action, because a gate nobody can neuter quietly is worth more than one that only usually works.
  
  It runs under the `vitest run` a scaffolded project already has. `// @vitest-environment happy-dom` in a docblock is the whole of its configuration — no Vite plugin, no alias, no kit package on the import path — because a gate that depends on the adopter's test configuration keeping a particular shape stops running the day they reshape it. `happy-dom` joins the React stub's dev dependencies to make that name resolve; the starter's node project already collects co-located `.tsx` tests but runs them in an environment with no `document`.
  
  The kit runs it too, from the template tree, exactly as an adopter will. A gate shipped and never executed here is the same silence one level up.
  
  `pithy ui add --auth` says the file is theirs and what it watches for, because a gate over a silence is worth nothing unnoticed.

- [`afa106f`](https://github.com/pithy-sh/pithy/commit/afa106f9ab58d4664eb2688711fdc925551ead11) Thanks [@kingmesal](https://github.com/kingmesal)! - The ambient types for `virtual:pithy/*` are now compiled against the projections they describe.
  
  `templates/client-env.d.ts` is 144 lines of hand-written declarations for four modules, copied into an adopter's Worker by `pithy ui add react`. The producers are each capability's `client:` projection, resolved by `resolveClientProjection` and rendered by `renderVirtualModule`, three packages away. Nothing compared them.
  
  **Because the declaration is the type, the compiler could not notice a drift.** A field a projection stopped emitting still typechecked everywhere in the adopter's app — the declaration said it existed. It was `undefined` at runtime, in production, in a browser, and nothing between here and there went red. The only checks were substring assertions in `@pithy-sh/cli` confirming the file against itself; the removal direction is precisely the one they cannot see, because the file still contains the string.
  
  `@pithy-sh/vite`'s `src/clientEnv.test.ts` closes it. Fifteen cases, each a real capability resolved through the real `resolveClientProjection` and rendered by the real `renderVirtualModule` — both branches of every union, the absent-capability answer included — and the rendered literal is assigned to the declared type in a throwaway TypeScript program with `tsc` as the comparator. Narrowing the union with `Extract` before the assignment is what makes it exact in both directions: a fresh object literal against a single object type is missing-property-checked and excess-property-checked at once. No expectation is written down anywhere.
  
  Proven able to fail, and permanently: every field of every projection, at every depth, is dropped, added beside, and retyped — one module each, three compiler runs — and every one must be red. That is also the reach assertion. A declared property this suite leaves green is one an adopter could read after the projection stopped writing it.
  
  It stays hand-written. Generating it is the better shape, but `Capability.client` is typed `(context) => ClientProjection` — `{ enabled: boolean }` plus a JSON catchall — so a capability's real shape exists only as an inferred object literal inside a closure and is erased at the interface. The only source in reach is the projected values, and a type inferred from a value is weaker than the file it would replace: the literal unions, the nullable blocks and the product element type all collapse to whichever branch one sample config took, and every doc comment is lost. No build step is involved either way.
  
  The CLI now asserts what is actually its own: the bytes it seeds are that file's, unaltered, in every scaffold.

- [`6226fc4`](https://github.com/pithy-sh/pithy/commit/6226fc48b5ca900d2e35f7c8fb6c29b7bf02b2a2) Thanks [@kingmesal](https://github.com/kingmesal)! - A screen's path and the router's redirect to it are one statement, not two literals that agree today.
  
  `router.tsx` held `SIGN_IN_PATH = "/sign-in"` and `PAYWALL_PATH = "/paywall"`. The other end of each was an `export const path` in a different seeded file, typed `string`. Renaming `/sign-in` to `/login` — an ordinary rebrand, and the most predictable edit an adopter makes to a file that is now theirs — typechecked, linted, built, and left the signed-out guard redirecting to the not-found screen. Nobody already signed in would ever see it.
  
  A screen claims the job it does — `export const role = "sign-in"` — and the router looks the path up. One statement, wherever the path moves to. Claim a role from `src/routes/app/` to take the job over, the same shadowing rule as a path. A role nothing claims throws, naming the export to add, rather than sending a visitor nowhere.
  
  Seven sites carried a copy in all: the router's two, the magic link's `callbackURL`, `signOut`'s
  redirect, and three `<Link to="…">` between screens. Each is now a role lookup or a declared export
  read directly, and `react.test.ts` refuses a template that writes a screen's path anywhere but on the
  line that exports it.
  
  The magic link is the same contract in the other direction. `sign-in.tsx` built `` `${origin}/callback` `` while `callback.tsx` declared `/callback`, and the kit's own `signIn.test.tsx` asserted a literal against a literal it also owned — so the round trip breaking was entirely unobserved by the test that looked like it covered it. The screen reads the export now, and both tests read it too.
  
  **Two gates are seeded with the screens ([#391](https://github.com/pithy-sh/pithy/issues/391)).** `src/router.test.tsx` and `src/routes/pithy/sign-in.test.tsx` travel into the repository where the rename actually happens. Each meets [#383](https://github.com/pithy-sh/pithy/issues/383)'s three properties: the failure it watches is silent, its expectation is a canary invented in the test file with a second assertion refusing a canary that has drifted onto a real path, and each was proven able to fail in a scaffolded project by planting the literal it exists to refuse.

- [`9abb6d3`](https://github.com/pithy-sh/pithy/commit/9abb6d3b84a0f35c88897ebebe10273838dd1562) Thanks [@kingmesal](https://github.com/kingmesal)! - A scaffolded front end mounts into a node it creates, so no renamed id can leave an empty page behind.
  
  `index.html` declared `<div id="root">`, `src/client.tsx` found it with `getElementById("root")`, and then guarded `if (container) { … }`. The guard was the defect: rename the div — an ordinary edit to your own HTML — and the app rendered nothing, threw nothing, logged nothing. An empty document with a 200, a clean build and a green suite. It is the failure mode hardest to attribute, because the first three things anyone suspects are their own code, their build and their Worker, and none of them is wrong.
  
  The page carries no mount node now. `client.tsx` creates the one it renders into, sets `#root` on it so the styling hook survives, and there is no second string for a rename to break. Anything you put in `<body>` is left alone; the app mounts after it.
  
  `src/client.test.tsx` is seeded with it ([#391](https://github.com/pithy-sh/pithy/issues/391)): it builds the document an adopter who renamed the div would have — a mount node carrying a deliberately wrong id — and asserts the app rendered anyway. Code that looks an id up goes red there; only code that creates its own node passes. Proven able to fail in a scaffolded project by planting the old shape.
  
  `routeGlob.test.ts` stops writing an `index.html` of its own too: it builds the seeded page, and its entry fixture carries the shape the templates now ship.

- [`a81d012`](https://github.com/pithy-sh/pithy/commit/a81d0123dd13dfb41736927bc47801a6e475a095) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker created through the API runs on a compatibility date its caller chose. **`createWorker` requires one.**
  
  `CloudflareWorkersManager.createWorker` supplied `2026-04-07` when the caller named none. It was not broken — that date is past [#385](https://github.com/pithy-sh/pithy/issues/385)'s fix — but it sat below the `2026-06-01` floor `compatibility.ts` holds every other Worker in this repository to, and it was the one date [#388](https://github.com/pithy-sh/pithy/issues/388)'s gate could not reach: the gate reads `wrangler.jsonc` manifests, and this was a TypeScript constant. [#388](https://github.com/pithy-sh/pithy/issues/388) named the hole in its own docstring rather than move a number in passing.
  
  **Moving it to the floor was the obvious answer and it is the wrong one.** A compatibility date is a behavior contract, not a version number — it is the date workerd pretends it is — and this one lands on Workers in accounts that are not ours. Re-picking the number changes what an existing caller's Workers run, silently, for somebody who never asked. And the new number goes stale on exactly the schedule the old one did, with the same gate still unable to see it. `compatibility.ts` makes that argument about `2026-03-03` already: *the minimum that fixes the last bug is exactly the number `2025-01-01` once was.*
  
  Requiring the date removes the class instead of re-picking the number, which is the move [#377](https://github.com/pithy-sh/pithy/issues/377), [#366](https://github.com/pithy-sh/pithy/issues/366) and [#394](https://github.com/pithy-sh/pithy/issues/394) each took. It is also the cheaper break: a caller who wanted `2026-04-07` writes `2026-04-07` and gets precisely what they had, and everybody else finds out at compile time rather than from a behavior change in production. `WorkersProvisioner` already promised this one level up — *"it carries no environment- or product-specific defaults"* — and the manager under it was the one place that was untrue.
  
  `metadata` may no longer also carry `compatibility_date`, and a date that is not an ISO date is refused here rather than by a 400 from Cloudflare. Two ways to state one contract is a precedence rule to remember, which is what this change exists to delete.
  
  **[#388](https://github.com/pithy-sh/pithy/issues/388)'s gate has no exception left.** Its docstring said so and now says why it does not.
  
  The reasoning is at the site, on `createWorker`, not only in the issue.

- [`bc1ddf1`](https://github.com/pithy-sh/pithy/commit/bc1ddf137d253790dc74633b09cb505fb1865bd6) Thanks [@kingmesal](https://github.com/kingmesal)! - Set the dependency floors the first release ships.
  
  `bun audit` went from 24 advisories to 5. The `hono` floor moves to `^4.13.2`, clearing seven —
  none reachable from the kit's own code, all reachable by an adopter composing `hono/cors` or
  `hono/jsx` through our range. `nanoid`, `postcss`, `fast-uri` and `js-yaml` cleared with a
  lockfile refresh.
  
  `postal-mime` moves to `^3.0.0`, and it is a security bump rather than a version bump. 2.7.x
  resolved a duplicated single-value header last-wins, so a sender could append a second `From:`
  below their own headers and choose the address `@pithy-sh/support` recorded as the sender, while
  every verdict above it was stamped against the topmost one. 3.0.0 resolves first-wins, which is the
  rule the header map already applied.
  
  Five undici advisories remain. Every `miniflare` 4.x pins `undici` at exactly `7.28.0`, so no
  floor of ours can move them, and miniflare 5 is alpha-only. miniflare is the local simulator; it is
  in no deployed Worker. `docs/STACK.md` §17 records that, and every other floor, with its reason.

- [`47e40ff`](https://github.com/pithy-sh/pithy/commit/47e40ff274e03100da64b87f5af190bf3025f2e4) Thanks [@kingmesal](https://github.com/kingmesal)! - Three contracts a scaffolded front end used to freeze in silence.
  
  **`/health` is one statement.** It was written in four places — `createBackend` mounted it, the route allowlist seeded it, `pithy deploy`'s probe appended it, and the bare home screen fetched it — and nothing compared any pair. That screen is the only one a project with no auth composed gets, and its whole content is the request: a rename in the kit rendered *"The worker says: unknown."* with a 200, no error, and nothing in a log. `HEALTH_PATH` in `@pithy-sh/core/src/worker/health` is now the one statement all four read. It imports nothing, so the client bundle can hold it without a server runtime.
  
  **The paths frozen at scaffold are checked by resolving them.** `vite.config.ts`'s `persistState` depth, both tsconfigs' `tsBuildInfoFile`, and `tsconfig.client.json`'s `include` are all relative to `apps/<worker>/`, and every one of them reads identically whether it is right or wrong. A wrong depth gives two Workers separate copies of one database. A narrowed `include` makes `tsc -b` exit 0 over a program holding no screens — the client's whole typecheck, gone, with no change in output. The gates live in the scaffolder's suite now, where a real project exists to resolve against, and each was proven red by planting the defect in one.
  
  **The unstyled report can fail a run, and runs again.** It checked whether Pithy's screens render styled, then printed once at `pithy ui add` and never asked again — while `styles.css` is the adopter's, so the ordinary way a screen loses its rules is an edit a week later. `pithy ui sync` re-runs it and `--check` exits 1 on a finding, alongside the shadowed-route check it already made. It reads every `.css` under `src/` rather than the paths a run planned, so a rule in a stylesheet Pithy never wrote counts. `docs/UI.md` says when it runs, what fails, and the one blind spot it keeps: a `className` given a bare identifier is not read.

- [`304a55b`](https://github.com/pithy-sh/pithy/commit/304a55bbc3d60634c3f3630f88cc97da99e1a83d) Thanks [@kingmesal](https://github.com/kingmesal)! - One statement for the project's local dev state root.
  
  `dev/orchestrator.ts` composed `join(projectDir, ".wrangler", "state")` itself, making
  three independent derivations of one directory. It reads `localDevStateRoot` now, and
  the scaffold gate holds the template's relative path against that function rather than
  against a deeper path two `dirname`s away.

- [`f75aec3`](https://github.com/pithy-sh/pithy/commit/f75aec387811fe603ae015d654b9eadb1fab0dc4) Thanks [@kingmesal](https://github.com/kingmesal)! - The Workflow determinism gate parses with the parser already in the tree, and Babel is gone.
  
  `@babel/parser` was a devDependency of `packages/cli` used by exactly one file: the [#331](https://github.com/pithy-sh/pithy/issues/331) gate that refuses a clock or a random source in a Workflow driver body. Nothing shipped, nothing ran it, no adopter ever installed it — and there was no reason for it.
  
  **The gate still needs a parser, so the first question was whether it does.** It resolves scopes, distinguishes a binding that holds a value from one that aliases a seam, stops at every function boundary, follows a call into a module-local function, and judges arity. A regex answers none of that, and [#326](https://github.com/pithy-sh/pithy/issues/326) finding 4 is what a gate that only looks like it walks costs. So the change is which parser, not whether.
  
  **`rolldown/parseAst`** — oxc, ESTree-shaped, TypeScript-aware. `vite@8` already depends on `rolldown@~1.2.1` for this repository's own test runner, so declaring `rolldown@^1.2.4` directly changed `bun.lock` by one line and added no package: same resolution, same binary, same bytes. `oxc-parser` is the same parser under a plainer name and would have resolved its own copy — nineteen platform bindings and about 3.6 MB — which is a swap dressed as a removal. `typescript@7.0.2` is tsgo and exports no classic compiler API, so the TypeScript already here was never an option.
  
  `ParseModule` was already a seam, so the parser is a parameter. What the swap forced is that the analyzer now speaks ESTree rather than Babel's dialect: `MethodDefinition` and `Property` for `ClassMethod` and `ObjectMethod`, `Literal` for `StringLiteral`, a `CallExpression` inside a `ChainExpression` for `OptionalCallExpression`, and a byte offset turned into a line rather than a `loc`. The one that bites: a method *wraps* a `FunctionExpression` in ESTree, so the walked scope has to be the function. Walk the method and the first node the walk meets is a deferred one — every driver in the kit reported clean, having parsed everything and read nothing.
  
  Which is why this is held to the swap by comparison rather than by argument. `analyseDrivers` ran over all 1023 sources under `packages/` with each parser, and over a second corpus of the same files planted with 75 violations across 19 of the 21 real driver bodies. Both outputs are byte-identical: same entrypoints, same drivers, same declared class names, same findings, same lines, same expressions. Then a clock planted in `PaymentsReconcileWorkflow.run` was named with its file and line, and a planted Workflow class failed the exact-population assertion. The gate bites exactly as it did.
  
  `@babel/parser` still resolves in `bun.lock`, reached by `@vitest/coverage-v8` through `magicast`. What went is the kit's declaration of it and the kit's use of it.

- [#417](https://github.com/pithy-sh/pithy/pull/417) [`36a66e7`](https://github.com/pithy-sh/pithy/commit/36a66e70630552c86722c71e62783a42cc094f27) Thanks [@kingmesal](https://github.com/kingmesal)! - The scaffolded SPA router reads and writes the query string.
  
  `usePath()` had no counterpart for `window.location.search`, and there was no `replace`. A screen whose state belongs in the address bar but not in the route had nowhere to put it, so it stayed in `useState` where history could not see it and the back button left the application. `pithy-sh/dashboard` is exactly that shape — a rail, an index and a record on one screen, where which kind and which row are navigation but neither is a route, because the rail is composed from a customer's manifest and `/users/usr_9f2c` would be a pattern for a set that may not exist on the next connection.
  
  Four exports, all against the `popstate` subscription that was already there. `useSearch()` returns `window.location.search` verbatim — the leading `?`, or `""`. `useSearchParam(name)` returns one decoded value, or `null`. `replace(to)` swaps the current entry rather than pushing one. `updateSearch(patch, options?)` sets a key for a string, clears it for `null`, and leaves everything else alone.
  
  **Both readers hand back primitives, and that is the decision.** A `URLSearchParams` is a new object every render, so every `useMemo`, `useEffect` and `useCallback` downstream of one re-runs forever.
  
  **`updateSearch` exists because the hand-rolled version has a trap that every call site meets separately.** Writing one parameter means reading the query, parsing it, setting a key, serializing it, and joining it back onto the path — and the join is where it goes wrong. `window.location.search` is `""` and never `"?"`, so a writer that appends a bare `?` after clearing its last parameter produces a URL that never equals the current one: every repeat call pushes another entry, and Back then walks through them one at a time without the page ever changing. Carrying the hash across is the other half nobody remembers. Both are handled once, here.
  
  `replace` is for a correction the reader did not make — a selection clamped back to nothing, a kind that left the manifest. Pushing one of those puts a state nobody chose into the back stack, and Back then lands on it and it is corrected again, forever. A place the reader *chose* to go is a push, which is why `<Link>` has no `replace`.
  
  `routes/pithy/otp.tsx` reads its prefilled address through `useSearchParam` now. It was the one template screen touching `window.location` directly, and it happened to work only because nothing navigates within that screen — a property of today's screens rather than of the router.

- [#420](https://github.com/pithy-sh/pithy/pull/420) [`2fdaf18`](https://github.com/pithy-sh/pithy/commit/2fdaf187119bf0e8ae1d64dd60fb656b98c413a4) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add matchmaking` and `pithy add rating` work. Both packages were complete — routes, migrations,
  seeds, workers tests, stamped versions, every repo-wide gate green — and neither shipped a
  `pithy.manifest.json`, which is the file `pithy add` reads for the bindings to write and the config to
  scaffold. So both refused, and refused in the way that costs most: the action line named the command that
  had just installed the package. Both ship a manifest and a catalog entry now, so both appear in
  `pithy add --list` and wire themselves.
  
  That matters most for matchmaking, whose two Durable Objects — `MatchmakingQueue` and
  `MatchmakingPresence` — have no supported path into a working `wrangler.jsonc` without one. Adding it
  writes both namespaces across every environment plus their `new_sqlite_classes` class-migration tag.
  
  **A second Durable Object capability now gets its own migration tag.** Every DO class used to merge into
  `v1`, which was correct while multiplayer was the only capability shipping one. Cloudflare remembers the
  last tag it applied and the next deploy sends only the tags after it, so appending a class into a tag that
  had already been deployed sent it to nobody: the namespace was never created and the deploy failed on a
  binding to a class with no migration behind it. `pithy add multiplayer` → `pithy deploy` →
  `pithy add matchmaking` is the path matchmaking's own README recommends, and it is the one that broke.
  Tags are now allocated per add and never edited after they are written, which costs a never-deployed
  Worker nothing.
  
  A package that is installed and ships no manifest is also its own refusal now, separate from a name that
  was never installed — same `core/not_found` code, but it no longer tells you to run the command you just
  ran. `capabilities/addable.test.ts` is the repo-wide gate that fails on the next capability package
  shipping no manifest or no catalog entry; it keys on `src/capability.ts`, because the manifest is the
  artifact that goes missing.
  
  Both READMEs are rewritten to the standard the other capabilities keep — starting at `pithy add`, naming
  their bindings, migrations, tables, and routes — and matchmaking ships a `docs/costs.md`.

- [`8c90e2c`](https://github.com/pithy-sh/pithy/commit/8c90e2c5b22b5a16e8372450af0d8068cfdacd29) Thanks [@kingmesal](https://github.com/kingmesal)! - Three Workflow hosts did not build, because a worker's module format is inferred from its default export.
  
  `@pithy-sh/support`, `@pithy-sh/media` and `@pithy-sh/vector` each ship a prebuilt Workflow host, and each exported only classes. wrangler decides a worker's **format** from one thing — whether the entry has a default export — so all three were read as service workers, and a service worker may not import `cloudflare:workers`:
  
  ```
  ▲ [WARNING] The entrypoint packages/support/src/workflows/worker.ts has exports like an ES Module,
            but hasn't defined a default export like a module worker normally would. Building the
            worker using "service-worker" format...
  ✘ [ERROR] Unexpected external import of "cloudflare:workers" and "cloudflare:workflows".
  ```
  
  `pithy dev` builds each worker separately and the other workers come up, so it scrolls past. The classification Workflow, the four enrichment Workflows and the reprocess Workflow simply were not running.
  
  **The four hosts that worked all have a cron.** Somebody wrote `export default { async scheduled(…) }` for the cron, and the module became an ES module as a side effect nobody named. The three with no cron had no reason to write one. A rule satisfied at the call site by whoever happened to need something else.
  
  So the rule is now stated where it belongs, and the population is derived rather than listed:
  
  > Every module in this kit that extends `WorkflowEntrypoint` has a default export.
  
  `cli/src/ci/workflowModuleFormat.test.ts` re-reads the tree on every run through the same walk the determinism gate uses, so a host added tomorrow is judged tomorrow with nothing to remember — and the walk finds hosts wherever they live, not under a `src/workflows/` glob. It is proved against fixtures in both directions before it is trusted against the tree.
  
  `workflowHostEntry(capability)` in `@pithy-sh/core/src/workflow/hostEntry` is what the three export. It refuses rather than being empty: `export default {}` would build and say nothing, while a Workflow host genuinely has no request surface — an app Worker starts its jobs through a Workflow binding — so an HTTP request arriving at one is a misconfiguration, and `core/not_found` naming the capability is the sentence that ends an operator's search. The `action` names the binding that does work and is stripped before the body goes out, like every other action.

- [`55af6d2`](https://github.com/pithy-sh/pithy/commit/55af6d2e421b8f476901e914124648e0c0ba0334) Thanks [@kingmesal](https://github.com/kingmesal)! - Seventeen packages import `@cloudflare/workers-types` and now declare it. It was a devDependency in every one of them.
  
  `@pithy-sh/core` got this right at [#315](https://github.com/pithy-sh/pithy/issues/315), and `tooling/browser-scopes/src/probe.ts` wrote down why in two halves: importing a package by name is what makes the dependency real, and declaring it as a dependency rather than a devDependency is what makes it satisfiable. Fourteen packages had the first half and not the second. Three more had neither. The entry moves section; the range stays `^5.20260729.1` verbatim, and the root `overrides` pin is untouched.
  
  **The reason it never bit here is not the reason the issue gave.** The issue said a published tarball ships bundled `.d.ts` from tsdown with the types inlined, so an adopter never asks. Nothing in this repository uses tsdown. No package publishes typings from `dist`; every one declares `"exports": { "./src/*": "./src/*.ts" }`, so **every** adopter compiles our raw TypeScript inside their own program — and a devDependency of ours is not installed for them. That makes the fault wider than the `pithy init` case the issue described, not narrower. What actually hid it is local: Bun hoists the workspace and the root pin gives every member one copy, so a sibling's devDependency resolves for everything in this tree. `docs/STACK.md` has prescribed `bun add zod @cloudflare/workers-types` — `bun add`, not `bun add -d` — the whole time. The manifests drifted from it one copied sibling at a time.
  
  Seventeen tarballs therefore gain a runtime dependency, `@pithy-sh/cli`'s among them, and the Workers types are several megabytes of `.d.ts`. That is the correct size for a package that publishes source importing them.
  
  **Two keep theirs as devDependencies**: `turnstile` and `tooling/vite-adopter`. Neither reaches a Workers type at all — turnstile's verifier is a `fetch` to Cloudflare's siteverify endpoint and the `Response` it reads is a global every Node program has, and vite-adopter is a compile fixture rather than a published capability. Promoting them would put that payload in two adopters' installs for nothing.
  
  **Nineteen files were not importing anything, and that is the half an import-by-name gate cannot see.** They put a Workers global in a signature — `D1Database`, `D1Meta`, `D1PreparedStatement`, `D1Result`, `KVNamespace`, `DurableObjectNamespace`, `ExecutionContext`, `ForwardableEmailMessage` — resolved through `types` in each package's own `tsconfig.json`. An adopter compiling that source gets `Cannot find name`, exactly as they would on a missing import, while every gate reads the package as clean. They import the names now: `audit`, `auth`, `cli`, `cloudflare`, `core`, `email`, `matchmaking` and `rating`.
  
  `packages/cli/src/ci/workersTypes.test.ts` is the gate, and it holds three directions: a package that imports the types declares them, a package that does not import them does not, and **no shipped source anywhere in the workspace names a Workers global it did not import**. That last record is empty, and empty is the assertion — a file that stops importing a name it still uses lands back in it and fails.
  
  The sweep only means that because it reads every workspace member. Its first draft read the two packages that declare the types without importing them, which is 2 of 25, and reported the tree clean while thirteen files were not; `packages/matchmaking/src/data/tables.ts` was byte-for-byte the shape `packages/rating` had just been fixed out of. It is also self-widening, which it demonstrated twice: `D1Result` was invisible because the only named import of it in the tree was in a `.test.ts`, and importing it in one file made the second file naming it ambiently fail immediately.
  
  A name the host platform declares is excluded, and the host is asked rather than listed — `ReadableStream` enters the vocabulary because `@pithy-sh/storage` imports it by name, and casting `Response.body` to it is not the ambient defect in any runtime. `name in globalThis`, measured against the Node 22 floor every package states.
  
  The gate is scoped to this one specifier. The general rule — every bare specifier a shipped source imports is a declared dependency — is the shape, and the docblock says why it is not asserted yet: the same sweep finds `vitest` and `miniflare` reached from `src/test-utils/*.ts` files that ship because nobody excluded them, and making a test framework a runtime dependency of the CLI would be the wrong answer to that.

- [`77e59e3`](https://github.com/pithy-sh/pithy/commit/77e59e34139540589f41e186a8a4e9dd2e862c3a) Thanks [@kingmesal](https://github.com/kingmesal)! - A gate whose subject is the repository is keyed on the repository.
  
  Turbo scopes a task to the files of the package that declares it. Eleven gates under `packages/cli/src/ci/` read past that line — `sourceFiles.test.ts` reads every tracked file in the tree, `fileModes.test.ts` every tracked file's mode, `compatibilityDates.test.ts` and `testIsolation.test.ts` walk the whole root, and five more walk `packages/`. Every one of them was scoped to one package while its subject was the tree, so a commit touching nothing in `packages/cli` left `@pithy-sh/cli:test` a cache hit and the gate replayed a pass over a tree it never saw.
  
  Reproduced with the cache warm, by planting one `U+200F` in `packages/payments/src/client/wholeUnits.ts` — the exact character the source gate refuses. `turbo run test --filter=@pithy-sh/cli` printed `Cached: 1 cached, 1 total` and `Time: 21ms >>> FULL TURBO`, replaying `3613 passed` from before the character existed. Run directly, the same tree fails and names it: `U+200F at byte 124`. This is [#427](https://github.com/pithy-sh/pithy/issues/427)'s own history — that branch shipped five of them past a green `bun run test`. **The stale answer is "pass."**
  
  **The planner was already right; only the hash was wrong.** `.github/scripts/crossPackageReads.ts` maps a changed path back to the package whose suite asserts about it, and CI has been adding `@pithy-sh/cli` on every `packages/**` change all along. Turbo then answered the job out of a cache computed for a different tree. So the key derives from that same register rather than from a second list: `packages/cli/src/ci/turboInputs.test.ts` reads it, asks `turbo --dry=json` what is actually hashed, and fails on any registered read a key has dropped. `turbo.jsonc` is inside the key it guards, so narrowing the declaration re-runs the assertion about the declaration.
  
  The other half is the artifacts. Turbo does not apply `.gitignore` to an explicit glob, so a bare tree glob hashes `node_modules/`, every `dist/`, and each package's `.turbo/turbo-test.log` — **which the hashed task writes itself**, a key that can never hit. The negations are named, and they are held to a probe the test invents rather than one anybody picked: every rule of every ignore file git consults — the root's, `packages/cli`'s, and the one husky generates for itself — becomes a path that rule and no other decides, planted for the length of the assertion, and any key still holding it is named.
  
  Planted rather than found, because reading the working tree made it a different assertion on every machine: one `packages/<pkg>/x.tmp` left by an interrupted atomic write turned it red naming neither the crash nor the file. Derived rather than cataloged, because a catalog is the defect one level up and had both halves of it — it read the root `.gitignore` alone, so the vendored `packages/cli/templates/` sat inside all four whole-tree keys unseen, and its probes were narrower than their rules, so `.dev.vars.dev` counted as covering `.dev.vars.*` while `.dev.vars.local` went on being hashed. Neither produces a false pass. Both produce a hash that differs between a developer's machine and CI, where the failure looks like the developer's.
  
  **The price, measured rather than estimated: one character changed in `packages/payments` costs `bun run test` 13m26s**, re-executing `@pithy-sh/cli`, `@pithy-sh/ui-react`, `@pithy-sh/browser-scopes` and `@pithy-sh/payments`. Three heavy suites now start on every change, and the cli one alone is 231 files and ~196s cold. That is what a gate reading every tracked file costs, and it is a deliberate trade: the alternative is not a cheaper gate but a green tick over unverified work. The follow-up that buys the time back is moving the eleven repo-wide gates out of `@pithy-sh/cli` into a root task of their own, so the whole-tree key drags eleven files behind it instead of a 231-file suite. Nothing here depends on that landing.
  
  One thing this deliberately does not do: collapse the declarations. `turbo.jsonc` now holds four verbatim copies of one negation list, on top of three each for `@pithy-sh/vite-adopter` and `@pithy-sh/browser-scopes`, and the prose in those two blocks used to promise they would fold into [#432](https://github.com/pithy-sh/pithy/issues/432)'s answer. **They cannot.** JSON has no way to name a value, and turbo's only shared-inputs mechanism is `globalDependencies`, which keys every task in every package — the end of caching, spent to save the duplication. What is general is the guard, not the declaration: one test stands over every package the register names and holds every one of those keys to it. The copies stay, checked. The two promises now say so.

- [`802513a`](https://github.com/pithy-sh/pithy/commit/802513a473828eee404b08d328a912b6b1faa8a4) Thanks [@kingmesal](https://github.com/kingmesal)! - The Workers Vitest integration is `@cloudflare/vitest-plugin`, and a scaffolded project says so.
  
  Cloudflare published version 1 of the Workers Vitest integration under a new name. `@cloudflare/vitest-pool-workers` is `@cloudflare/vitest-plugin`, and the configuration API is unchanged. The old name is not deprecated on npm — its `latest` is `0.22.0`, published two days before `@cloudflare/vitest-plugin@1.0.0` — but version 1 is where the integration continues, so that is what to follow. Every package here takes the new one at `^1.0.0`.
  
  **Your repository needs the same three edits**, and a `pithy init` scaffold has already had them. The dependency in `package.json`, the `cloudflareTest` import in `vitest.workers.config.ts`, and the `/// <reference types="@cloudflare/vitest-plugin/types" />` line in `cloudflare-test.d.ts`. Cloudflare ship a codemod that does all three — `bunx @cloudflare/codemods vitest:pool-workers-to-vitest-plugin`, with `--dry-run` to read it first. It rewrites prose as readily as code, so check what it touched.
  
  **Seventeen of these eighteen releases change nothing you can run, and that is the point.** Bytes do move in all eighteen tarballs — `bun pm pack --dry-run` shows every capability package shipping its `package.json`, its `src/cloudflare-test.d.ts`, and in sixteen cases its `vitest.workers.config.ts`, and this commit rewrites all three. None of them is runtime code: a devDependency name, a `/// <reference types>` line, and a test config. Nothing an import of `@pithy-sh/<capability>` reaches is touched. A patch version that says so is how the note above gets to the repositories that need it. `@pithy-sh/cli` is the one real change: it vendors `templates/starter`, so `pithy init` now scaffolds the new name.
  
  **The rename is not free, and the cost is one line of `docs/STACK.md`.** The old caret held the test harness on `miniflare` 4 for nothing — for a `0.x` package it resolved below the 0.20.0 that first pinned a `miniflare@5.x-alpha`. Version 1 is that same line renamed, so `*.workers.test.ts` now runs on `miniflare@5.20260820.0-alpha` and workerd `1.20260820.1`. That is dev-side only, and it is not the first alpha here: `wrangler` is a devDependency of eighteen packages under `packages/`, hoisting to one `wrangler@4.123.0` that has carried a nested 5.x-alpha for our own suites all along. The kit ships no wrangler — `pithy dev` execs the one in your repository. What the kit *does* ship is `miniflare` itself, a runtime dependency of `@pithy-sh/cli` that `pithy migrate` and `pithy seed` construct, and that stays declared at `^4.20260722.1`. So the harness and the migrator now run different workerd builds, and no common compatibility date holds them together — nothing the CLI constructs `Miniflare` with passes one. `docs/STACK.md` names that exposure rather than leaving it to be found.
  
  `packages/core/src/worker/envIsolation.workers.test.ts` is new, and pins the `process.env` a workers test sees. `@pithy-sh/core` declares no `files` and carries no `.npmignore`, so `src` packs whole and that file goes to the registry with it — the second tarball here to gain content rather than only rename it. That is core's packaging, unchanged by this commit and not a thing to fix inside it. The test-isolation gate exempts workers projects because workerd inherits nothing from the host, and that reason was a comment reporting a count from an older workerd. It is an assertion now — and the gate resolves the path it cites, so the evidence cannot be renamed away while the exemption stays green.
  
  Nothing in this repository reached for `fetchMock` from `cloudflare:test`. It went in 0.13.0 — the same single release that replaced `defineWorkersConfig`/`poolOptions.workers` with the `cloudflareTest` plugin, and the one `packages/core/vitest.workers.config.ts` names for that. 0.12.21 still exports `defineWorkersConfig` and still ships `fetchMock`; 0.13.0 exports neither. `cloudflare:test` is imported for `env`, `runInDurableObject` and `runDurableObjectAlarm`, and for nothing else.

- [`31a7620`](https://github.com/pithy-sh/pithy/commit/31a7620a6bc5a05d43a4ec00cb4395af28fff0a5) Thanks [@kingmesal](https://github.com/kingmesal)! - The kit writes American English, and an email job is `canceled`.
  
  **One line here is a break, and it is the `@pithy-sh/email` job status.** `EmailJobStatus` spelled its final state `cancelled`; it is `canceled` now. That string is not internal — it is a column value in `pithy_email_jobs`, the `status` field of every job the control-plane routes return, the `?status=` filter on `GET /email/jobs`, and the `status` of the `SendOutcome` a send resolves to. **If your code compares `status === "cancelled"`, or filters a job listing on it, that comparison is now always false and you must update it.** Nothing warns you: it is a string against a string, so it fails quietly by matching nothing rather than by throwing. Grep your repository for the seven-letter spelling before you take this minor.
  
  **There is no migration, and that is a fact about this moment rather than a shortcut.** `0001_init.ts` declares the column as `.addColumn("status", "text", (c) => c.notNull())` — bare text, no CHECK, no enum — so the value set lives only in Zod and the database has nothing to alter. And no database anywhere holds a row spelling it the old way: every package is `0.0.0`, `npm view @pithy-sh/email version` still 404s, and `0001_init` *is* the schema under CONTRIBUTING.md's pre-publish rule. Both halves were re-checked before the value moved. **Once a version is cut this inverts** — a status value that has been written somewhere real is history, and changing it then costs a migration plus a compatibility window for the rows already carrying it.
  
  **The two capabilities stopped spelling one concept two ways, and they got there from opposite directions.** `@pithy-sh/payments` already had `canceled` in `PurchaseStatus`, and it keeps it because it is *Paddle's* wire value — rewriting a vendor's own string would be inventing a translation layer over somebody else's API. `@pithy-sh/email`'s was the kit's own vocabulary: nobody else names those states, so the spelling was ours to pick and we picked the one the rest of the prose uses. Two arguments, one spelling. The reason is written above the enum in `email/src/data/enums.ts` so the next reader finds the decision instead of re-deriving it.
  
  **Every other package here changes prose only, and no runtime behavior moves in any of them.** Comments, doc comments, test names, Zod `.describe()` text, `docs/`, each package's own `README.md` and `docs/`, and the `templates/` starter that `pithy init` vendors — en-GB spellings became en-US throughout. The package READMEs matter more than their line count suggests: sixteen of the eighteen manifests declare no `files`, so a README ships in the tarball and is the most-read prose here. Bytes do move in these tarballs, because `src` packs whole and a `.describe()` string is runtime data an adopter can read; nothing an import reaches behaves differently. Twenty of the twenty-one packages carried at least one. `@pithy-sh/multiplayer` carried none and takes no bump.
  
  **A sweep like this is mostly a list of words it must not touch, and that list is the work.** Several near-neighbors are already correct American English and were left alone: `cancellation`, `fulfilled` / `fulfilling` / `fulfillment`, and `enrolled` / `enrolling` all keep their spelling, and only the exact words `fulfil` and `enrol` moved. `programme` was read one instance at a time rather than replaced, because it is right in both dialects when it means a broadcast and wrong when it means a scheme. Two third-party wire values that look exactly like the thing being fixed stay as they are: Lemon Squeezy sends `cancelled` and `payments/src/rails/lemonSqueezy/objects.ts` still maps `case "cancelled": return "canceled";`, which is the boundary doing its job, and Cloudflare's own build outcome in `@pithy-sh/cloudflare` is `cancelled` because that is what the API returns.
  
  **A census keeps it true.** The rule is *the words this project writes are American*, and it is now a test over committed source rather than a thing whoever greps next has to remember. It was watched failing on a planted spelling before it was trusted, and it is proven not to flag a wire value, a generated vendor notice, or a quoted third-party string — by planting one of each. The exceptions are named with their reasons beside them, which is the part a word list alone could never carry.

- [`d4e5784`](https://github.com/pithy-sh/pithy/commit/d4e5784d086a92515db0445241df5d69286e33e5) Thanks [@kingmesal](https://github.com/kingmesal)! - The dev port registry is one file per machine, so two Pithy projects no longer both bind 8787.
  
  `.dev-ports.json` lived at the main repo root, which meant the registry partitioned on the checkout. Every project on a machine kept its own, every one of them started empty, and every one of them allocated block 0. `pithy dev` on the default branch of a second project asked for the same twenty ports the first was already running on — not a feature-worktree edge case, the very first thing every project does. The port check caught it and refused, correctly and with no remedy: nothing in either registry knew the other project existed, so nothing could say who held the port or move anyone off it.
  
  **It is now `dev-ports.json` in the Pithy config directory** — `$PITHY_CONFIG_DIR`, then `%APPDATA%\pithy`, then `$XDG_CONFIG_HOME/pithy`, then `~/.config/pithy` — resolved through the same `stateDir()` as `state.json` and `<project>/secrets.jsonc`. At the config **root**, deliberately: a `<config>/<project>/` directory would put back the partition this moved to remove.
  
  **The key is the absolute main-checkout root, then the branch.** Not the project `name` — two unrelated projects can share one, and here that collision would hand them the same ports, which is the defect. The root comes from `git rev-parse --git-common-dir`, so every worktree of a repository files under one key.
  
  **A checkout that is gone frees its ports.** At the repo root the registry died with the checkout, so `rm -rf` cleaned up for nothing; machine-wide, nothing else ever would. Every allocation prunes any root no longer on disk, under the same lock, including on the idempotent path — a machine whose steady state is `pithy dev` on settled branches otherwise never prunes at all. Only a definite `ENOENT` counts as gone: a root the CLI merely could not reach keeps its blocks, because deleting a live checkout's whole allocation set on an unreadable mount is not recoverable by anything that can no longer reach it either.
  
  `reclaimPortBlocks` still rebuilds the registry from the blocks live worktrees hold, and what it guards has narrowed rather than gone away: outside every checkout, no clone and no `git clean` can take the file — only a wiped config directory, a new machine, or a relocated `$PITHY_CONFIG_DIR`. It reclaims for the checkout it was run in and no other, so after a wipe a project that has not run yet is not protected by one that has; and pruning cannot separate a deleted checkout from a moved one, so a moved repository frees its blocks until something in it runs again. **`pithy dev` now re-registers on the pinned path too**, which it did not before: the whole reclaim sat on the branch that runs when there is *no* `.dev.config.json`, so a settled project — the only kind that has these blocks to lose — repaired nothing, and only `feature create`/`sync` ever did. It is gap-filling and cannot move a live allocation, and it is best-effort, so a config directory that cannot be written still leaves `pithy dev` starting off its pinned ports. Both windows end at `pithy dev`'s dual-stack port check, which reports a conflict rather than letting two Workers onto one port.
  
  The root key is the **canonical** path, on both sides. Two things derive it — `git rev-parse --git-common-dir` for the registry, `git worktree list` for the worktree lifecycle — and they must produce the same *string*, not merely name the same directory, because `feature create` reserves through one and `destroy` frees through the other: a disagreement is a free that no-ops while still reporting `portsFreed: true`, over a block that then leaks for the life of the machine. They diverge one way per platform. On POSIX, `--git-common-dir` answers `.git` and resolving that against the working directory keeps whatever symlinks were walked to get there, while `worktree list` reports the real path. On **Windows** git emits forward slashes (`C:/code/app`) where `dirname` and `realpath` give backslashes — so canonicalising only the first side would have fixed POSIX and broken Windows, in the worktree case that `feature destroy` always runs from. Both now go through one helper, and a test asserts the equality itself across main checkout, worktree, and symlinked spellings of each, rather than either side's shape. CI is Linux on every job, so nothing else would have caught the Windows half.
  
  **`pithy doctor` prints the resolved path on every run**, on the same rule as the `Secrets:` line: inside the checkout the registry was at least in the file tree you already had open, and here nothing in your project mentions it. It also names a `.dev-ports.json` an older CLI left at your checkout root, because nothing reads that file any more and editing it changes no ports.
  
  No migration. Nothing is published, so no registry a released CLI wrote exists; a stray repo-root file is ignored, and the `.gitignore` line stays so an existing one does not become untracked and unignored at once. The file itself is written at the umask, like `state.json` and every other local-state file — it holds port numbers and paths, not credentials, which is the same decision `.changeset/150-token-mint-writes-owner-only.md` recorded for it under its old name. Its **directory** is another matter: `<config>` is `0700`, because `cloudflare.json` sits directly in it, so creating it goes through the one helper that says so rather than a private `mkdir`. On a new machine the first `pithy dev` can be the first thing to create that directory, and a fourth writer landing it at the umask default is exactly the failure `devSecrets/mode.ts` was written to end.

- [`2337456`](https://github.com/pithy-sh/pithy/commit/2337456baed2faba0372d19d88489eb4ad80254b) Thanks [@kingmesal](https://github.com/kingmesal)! - A workers suite cannot see a Cloudflare credential, and the guard that says so cannot be emptied.
  
  [#198](https://github.com/pithy-sh/pithy/issues/198) stopped unit suites authenticating against a live account, and the fix exempted every `*.workers.test.ts` project on a sound reason: workerd inherits nothing from the host, so there is no ambient token to blank. That answers **inheritance** and says nothing about **declaration**. A `cloudflareTest({ miniflare: { bindings } })` entry writes a host-computed value into workerd's `process.env` by design — five configs use it for `SECRETS_ENCRYPTION_KEYS: devEncryptionKeys()`, a key minted for the test and exactly what bindings are for — and the shape one line over is `CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN`. Nothing refused it. The exemption was a door.
  
  **Two gates close it, and they are halves rather than duplicates.** `vitest.workers.setup.ts` at the repository root runs inside workerd and throws on any Cloudflare credential visible there, whatever put it in — a binding, a future pool option, a harness change nobody read. All seventeen workers projects load it. And `packages/cli/src/ci/testIsolation.test.ts` refuses a workers config that reads `process.env` at all. Neither is redundant: a declaration reading the operator's shell carries nothing on a machine with no token exported, which is every CI runner, so the runtime guard passes a real leak on exactly the machine the gate has to be trusted on. Measured — a planted `process.env.CLOUDFLARE_API_TOKEN ?? ""` ran 166 tests green with no token exported. The scan owns the declaration; the guard owns the runtime.
  
  **The runtime guard reads the bindings, not only `process.env`, because a compatibility flag decided whether those are the same thing.** A declared binding lands in `process.env` only while the config states `compatibilityFlags: ["nodejs_compat"]`. Measured on `@pithy-sh/core`: delete that one line, declare `bindings: { CLOUDFLARE_API_TOKEN: "leaked-nocompat" }`, and the whole set goes green — the scan returns `[]`, the workerd assertions pass, and the credential is fully readable from any test through `env` from `cloudflare:test`. Blindness cannot be detected from inside either: with the flag and without it, `typeof process` is `"object"`, the key set is the same seven, and `process.version` is `"v22.19.0"`. So the guard reads the bindings themselves, where no flag can hide them, and `testIsolation.test.ts` holds every workers config to the flag — a suite exercising a workerd the deployed Worker is not is worth refusing on its own.
  
  **The source scan follows the imports rather than the file name.** Its own docblock rejected a narrower rule as "walked around by a helper that reads the environment one call away", and a rule scoped to `vitest.workers.config.ts` had that hole: all seventeen import `../../vitest.shared`, where an `export const HOST_TOKEN = process.env.CLOUDFLARE_API_TOKEN ?? ""` would be invisible and would flow straight into a `bindings` entry. The population is now every repository module a config reaches, transitively — derived by walking relative imports, so the next one is covered by the commit that adds it — and a specifier the walk cannot resolve is reported rather than skipped. The stripper it reads through is string-aware for the same reason: a `//` inside a URL and a `/*` inside a `**/*` glob each forged a comment that blanked a real `process.env` read, and both were silent.
  
  **`visibleCredentialKeys` is the one new export**, on `@pithy-sh/cloudflare`'s `src/env/devVars`. It answers which of `CLOUDFLARE_ENV_KEYS` an environment carries a non-empty value for — non-empty, because `vitest.shared.ts` pins all four to `""` and the CLI's `process.env` overlay already reads a blank as unset. That module imports nothing at all, and now must keep importing nothing: it is bundled into workerd as well as run on the host, so a `node:` import in it breaks seventeen suites at collection.
  
  **The guard is gated on doing something, which for one review it was not.** Every check around it proved seventeen configs cite the file and that the file exists. Replace its body with `export {};` and all of them stay green — 18 passed in the CLI gate, 169 in `@pithy-sh/core`'s workers project — with the whole mechanism retired in silence. That is this repository's named recurring defect one level up from where the change looked for it. So the guard records its scan on `globalThis` and `packages/core/src/worker/envIsolation.workers.test.ts` reads the record back from inside workerd, where the guard runs. The throw is the one clause still held by text, and deliberately: proving it at runtime means putting a live credential into a real workers pool.
  
  **The scaffolded config is scanned too.** `templates/starter/vitest.workers.config.ts` can state neither setup file — both are absolute paths only this checkout has — so it stays out of the walk that loads configs. It does not stay out of the source scan, which names no path and forbids a text. It is the one workers config in this tree that becomes somebody else's code, so a scaffolded `bindings: { CLOUDFLARE_API_TOKEN: … }` would ship from here and reach *their* account.
  
  **Nothing changes for an adopter's own repository.** The scaffold is unchanged, and the guard is a repository-root file that `pithy init` does not copy. What moves in these tarballs is a `setupFiles` line in seventeen `vitest.workers.config.ts` files that pack with their `src`, plus the new function — no runtime code, and nothing an import of `@pithy-sh/<capability>` reaches.

- [`f85db3b`](https://github.com/pithy-sh/pithy/commit/f85db3be3982d38a9aac96389118bf6da4d4a347) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker can decline an optional binding, and both commands respect it.
  
  Name it in `declinedBindings` in that Worker's `pithy.config.ts`, with the reason. `pithy upgrade` leaves it out of `wrangler.jsonc`; `pithy doctor` reports it as declined and prints the reason back. A stanza deleted by hand stays deleted.
  
  The reason is required. A binding simply absent is indistinguishable from one somebody forgot, which is the state this replaces.
  
  Declining a required binding, a Workflow, or a Durable Object is refused before an upgrade writes anything. A decline naming a binding nothing composes is reported and stays green — `pithy remove` leaves exactly that state.

- [`157bb56`](https://github.com/pithy-sh/pithy/commit/157bb5660cd6429c45d617ae79258b7bbcd872a3) Thanks [@kingmesal](https://github.com/kingmesal)! - Adding a language to email costs no configuration.
  
  **The send Worker is now built with the kit's own email copy rather than sent it.** It is a separate deploy with no request and no access to `pithy.config.ts`, so anything it does not bundle has to be stamped into it as a variable — and the kit's own Spanish was doing exactly that, on every provision run, filling 61% of Cloudflare's 5120-byte per-variable ceiling with data that changes only when the kit releases. Held beside the English it translates, the host is deployed with it and a project that overrides nothing deploys no catalog variable at all.
  
  **What travels is your diff.** Override one `email/` sentence and one sentence travels. Add a locale the kit ships and nothing travels, which is the property that makes adding languages free: the ceiling is no longer reachable by anything the kit writes, only by an override set large enough to outgrow a variable on its own.
  
  **A kit sentence still lives in exactly one place, and which package that is now follows how it reaches a reader.** `@pithy-sh/i18n` keeps what no capability can hold — the error taxonomy, whose domains are not capability names, and the screens, which are copied into an adopter's repository rather than imported. A capability keeps its own domain in every language, which is what `Capability.messages` already meant and what the domain rule already said. It also keeps principle 4 intact in both directions: no capability imports another, which a dependency edge for this data would have broken.

- [`0966b3f`](https://github.com/pithy-sh/pithy/commit/0966b3f01426857b2024662f6e5f98aac4336411) Thanks [@kingmesal](https://github.com/kingmesal)! - A scaffolded project resolves one React.
  
  Nothing under `@pithy-sh/*` is published, so a kit is consumed from a sibling checkout by symlink — and Vite resolves a symlinked package from its realpath, so a kit package importing `react` gets the *kit checkout's* copy. Two copies of React is `invalid hook call` on every kit component the project mounts, and the stack blames the component rather than the resolution.
  
  Two files ship the fix, and they need different mechanisms. The Worker's `vite.config.ts` gets `resolve.dedupe`, which works there because that config's root is the Worker directory, where React is installed. The project's `vitest.config.ts` gets an explicit alias, because `dedupe` resolves from the config's root — the repository root, which in a `pithy init` layout has no React at all. It finds nothing, changes nothing, and says nothing about it, which is the failure that is worst to debug.
  
  Two alias rules per package, an exact one and a prefixed one, or `react-dom` is rewritten through the `react` entry.
  
  A project scaffolded before this gets neither half from a re-run — `pithy init` does not run twice, and `pithy ui add` never overwrites an existing `vite.config.ts`. `docs/UI.md` § One React says which half you are missing and what to paste.
  
  It is not a workaround for the symlink. It is what every linked-package setup needs, and it costs nothing once the kit is published.

- [#456](https://github.com/pithy-sh/pithy/pull/456) [`f4e243d`](https://github.com/pithy-sh/pithy/commit/f4e243d023ff38e02a7958b228c8308b780b42a5) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy feature create` cuts from local `main`, and a failed create can be destroyed.
  
  The base was `origin/main` whenever that ref existed, so a repository holding unpushed work started every
  feature before that work — 159 commits, on the adopter that found it. The symptom was a config error
  naming a field the branch was too old to have, which says nothing about the base; where the older tree
  still loads there is no symptom at all and the branch is simply rooted in the past. It cuts from local
  the local trunk now — named by `origin/HEAD` so a repository whose trunk is `master` is not handed a
  stale local `main` — reports how far behind its remote that trunk is rather than refusing, and falls back
  to `HEAD` where there is no local trunk. The report carries the ref it cut from, and it is null when
  nothing was cut: an attached branch's base is whatever somebody else chose, so the behind-remote line is
  not printed over it.
  
  `pithy feature destroy` no longer needs a Worker config to load. Its local half — free the port block,
  prune the worktree — is derived from the branch and the root config, which is what the state it exists for
  demands: a create that failed partway leaves a worktree whose config throws, and teardown used to throw on
  the same config before reaching it. The block leaked to a branch that no longer existed. The remote half
  still cannot run without those configs, so an unloadable one is refused unless `--local-only` says the
  remote half is not wanted.

- [#457](https://github.com/pithy-sh/pithy/pull/457) [`80aa063`](https://github.com/pithy-sh/pithy/commit/80aa063a2c2a0ca9e86b8649e218f43a6628cccc) Thanks [@kingmesal](https://github.com/kingmesal)! - "Cannot tell" is no longer read as "nothing".
  
  Nine commands built their audit emitter from `resolveWorkers(…).then(projectCapabilities).catch(() => [])`. An empty list means no `audit` capability was found, which is exactly what a project that never composed one looks like. So a single Worker config that would not import — a fresh CI checkout where a capability package did not install — let `pithy deploy --env prod` ship every Worker, print `Done.`, exit 0, and write no row for a project that audits. The module's own standard says why that is the worse outcome: an audit trail you cannot tell is broken is worse than none.
  
  `pithy token` derived credential policy from the same emptied set. `resolveTokenProfiles([])` returns `ci-system` and drops every capability's `ciPermissions`, so `pithy token list` told an operator auditing live credentials that capability-profile tokens do not exist, and `pithy token rotate ci-system prod` minted a replacement carrying only the base permissions before deleting the fully-permissioned one it replaced.
  
  The third state is threaded instead. A project with no Workers is `[]`. A config that will not load is an unknowable set, and it carries the sentence saying which worker and why — so a refusal names the file rather than inventing "a config will not load" for one that is simply absent. `createProjectCliAudit` is the single builder those nine copies collapse into, and an unknowable set produces an emitter that names every event it could not record instead of falling silent.
  
  **The refusal lands only where the answer is load-bearing.** `pithy token mint`, `rotate` and `list` each read the profile registry, and each refuses. `revoke` composes its name from the root config alone, so it still runs — that is the command you reach for during a credential leak, and taking it away because an unrelated Worker's config is broken on this checkout would be the fault `[#454](https://github.com/pithy-sh/pithy/issues/454)` removed, not a new safety.
  
  `pithy add` and `pithy remove` no longer load every Worker's config to write one. `--worker` narrows before the load, so one broken sibling stops disabling the wiring commands for the whole project — including when editing a healthy Worker was the way around the broken one.
  
  And a Worker whose `pithy.config.ts` is absent is reported rather than swallowed. `feature destroy` was handed a set that was incomplete rather than empty: the manifest pass still deleted what it had recorded, the reconcile backstop no longer scanned that Worker's bindings, and those resources leaked while the run exited 0.

- [#460](https://github.com/pithy-sh/pithy/pull/460) [`a9d0368`](https://github.com/pithy-sh/pithy/commit/a9d0368637888d18a136251e41e97de3dd08347b) Thanks [@kingmesal](https://github.com/kingmesal)! - A seed can ask where its own Worker answers.
  
  `SeedPrepareContext` carried `env`, `project`, `secret`, `preferences` and `seeded`, and nothing that said what origin the environment would answer on. So a set that registers something pointing back at the app — a self-connection, a webhook target, an OAuth callback — had nothing to ask, and wrote the address down. The kit's own first adopter did exactly that: `const DEV_ORIGIN = "http://localhost:8787"`, under a comment predicting its own failure.
  
  **The port is allocated, not configured.** Each checkout reserves a block and pins one port per Worker into `.dev.config.json`, which is the whole reason two features can run at once. That makes the literal right in the first checkout on a machine and wrong in every other one — a connection that registers cleanly, pings, and denies every real call. Worse when the first checkout is also running, because then the second one addresses the first one's Worker.
  
  `context.origin` is that address, resolved from the allocation the run was actually given.
  
  **Read back, never recomposed.** `buildDevConfig` mints `http://localhost:<port>` in exactly one place, and the seeder reads that string rather than composing a second one — two rules for one value is how the two disagree later. A test writes a config whose origin and port disagree and fails anything that recomputes it.
  
  **An address, not an identity.** It says where to reach this Worker, on this machine, now. Nothing stored and verified later — an issuer, an audience, a signing scope — may be built from it, because the same project answers on a different origin in every checkout and every environment.
  
  **`null` is an answer.** A clone that has never run `pithy dev`, a Worker added after the block was pinned, or any environment but `dev`: a deployed address is declared rather than allocated, and `pithy env` is what answers it. `resolveWorkerAddress` still returns `null` for `dev` for the same reason in reverse — a localhost URL is not a deployed Worker's address. A set that cannot work without an origin refuses and says so, because an invented one would be indistinguishable from a real one.
  
  The acceptance test drives two real port allocations against one machine-wide registry and asserts the two runs see different origins, each equal to what its own checkout was pinned. No port literal appears in an assertion — a fixture that named one would pass against the defect.

- [#461](https://github.com/pithy-sh/pithy/pull/461) [`067355c`](https://github.com/pithy-sh/pithy/commit/067355c9eb378744ea2f98a368a5f46a07e74fca) Thanks [@kingmesal](https://github.com/kingmesal)! - The documentation is on `pithy.sh/docs`, and the kit now says so.
  
  Every package README is a front door: what it is, `pithy add <name>`, and the link. 3,749 lines became 509. Five documents the site fully carries are retired, and the rest each carry a line naming the page that renders them.
  
  What stays, and why, is now one rule in `CONTRIBUTING.md`. A document a test reads off disk is specification rather than documentation — `docs/CLI.md`, the twenty-six command pages, `docs/NAMING.md`, `docs/I18N.md` — so it does not move. A document something here names reaches an adopter through a config error, so it stays where it is: eight under `docs/` and the per-package pages a manifest, a catalog entry or a source comment sends a reader to. `docs/BRAND.md`, `docs/CONVENTIONS.md` and `docs/STACK.md` are neither, because they are written for a contributor and the site does not render them.
  
  `docs/DEPLOY.md` is the fifth retirement and the only one that was also wrong. It said the scaffold is a single Worker with `wrangler.jsonc` at the root and that deploy falls back to it — but `templates/starter/apps/` is the scaffold and `scaffoldWorker` stamps into `apps/<name>/`, so the fallback it described has no scaffold to catch. Nothing in the repository read it; `docs/commands/deploy.md`, `docs/commands/migrate.md` and `docs/UI.md` linked to it, and all three now point at the site.
  
  The kit also exports what it contains. `docs/catalog.generated.json` names every capability, every command's flags and every error code the kit defines, so the site's docs check reads a value instead of a regular expression over TypeScript — the read that once lost `i18n` to a character class with no digits in it. CI fails on a stale one, because a stale export does not fail the site's check: it passes every page against a kit that has moved.
  
  `globalFlags` names the six flags parsed outside any command's `args` — `--help` and `--version` in both spellings, and the hidden `--pithier` and `--pithiest`. It is composed from the modules that answer them rather than listed, because the hidden pair was missed on the first pass and a list would have gone stale again on the seventh. Hidden from `--help` is not hidden from a docs check: `docs/commands/alias.md` documents both, and an export without them makes a page the kit's own tests pin read as citing flags that do not exist.
  
  `commands[].flags` carries every spelling citty answers to, not only the declared one — the camelCase form of a kebab-case name, and `--no-<name>` on a boolean. Both are citty's own behavior rather than ours, and both were false failures waiting to happen: `docs/commands/ui.md` puts `[--auth | --no-auth]` in its synopsis and `ui.ts`'s own description offers `--no-auth for the bare SPA`, so an export without it reported the most carefully written pages as the wrong ones.

- [#464](https://github.com/pithy-sh/pithy/pull/464) [`51cf9bf`](https://github.com/pithy-sh/pithy/commit/51cf9bf44ba79b705627504713d23b85a38036e9) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker started by `pithy dev` is told where it itself answers.
  
  `pithy dev` allocates a port block per checkout and pinned the result in `.dev.config.json`, then published every worker's origin to that worker's **siblings** as `<STEM>_ORIGIN` — and never to the worker itself. So the one address a Worker cannot work out had to be written down: `Host` is caller-controlled, so deriving it from a request takes your identity from whoever called you, and a `vars.BASE_URL` in `wrangler.jsonc` is right in the first checkout on a machine and wrong in every other one.
  
  Every wrangler-launched Worker now gets `--var BASE_URL:<its own allocated origin>`, read verbatim from `.dev.config.json` rather than rebuilt from the port. A `--var` beats a config `vars` entry, so a project that already wrote a dev `BASE_URL` down is corrected rather than asked to edit anything. Deployed environments are untouched — `applyDomains` still generates theirs from the `domains` declaration, and nothing here runs outside `dev`.
  
  **What it cost to not have.** `pithy-sh/dashboard#95`. That Worker composes `controlplane`, where `BASE_URL` is the `iss` on every token it signs. A second checkout seeded its self-connection at `http://localhost:8807` — correctly, via `SeedPrepareContext.origin` ([#458](https://github.com/pithy-sh/pithy/issues/458)) — and then signed `iss: http://localhost:8787`, because that is what the file said. `POST /api/control-plane/token` answered 200, `GET /control-plane/manifest` answered 401, and every value that could be inspected in D1 agreed with itself, because the one that disagreed was on the token. The dashboard's rail silently dropped every kind that needs a manifest, which reads as a broken product rather than a misconfigured checkout. This is [#458](https://github.com/pithy-sh/pithy/issues/458) one layer out: the seed could ask, and the Worker registering it still could not.
  
  **A capability host is handed nothing, and that is the interesting case.** A host's `BASE_URL` is the *app's* origin, not its own — it holds no public route, and a verification link it mails has to arrive back at the app. `materializeHostConfigs` already writes that into the host's generated config, so overriding it here would have pointed every callback at the mailer. `<STEM>_ORIGIN` and `BASE_URL` sit two functions apart, look alike, and mean opposite things: one is somewhere to send a request, the other is who you are. Both now say so.

- [`818a596`](https://github.com/pithy-sh/pithy/commit/818a59624d1b2fa4370cd713abb66f3bdbbc746f) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker launched by a custom `dev.command` is told its own origin too.
  
  The first half of [#462](https://github.com/pithy-sh/pithy/issues/462) handed a Worker its allocated origin as `--var BASE_URL` on the `wrangler dev` argv. That misses every UI-bearing Pithy app, which is most of them: they run through a custom `dev.command` — a Vite dev server, not wrangler — where there is no argv to append to. The Worker that motivated the issue was one of them, so the first half fixed the four workers that were already fine and not the one that was broken.
  
  `@cloudflare/vite-plugin` takes a Worker's `vars` from `wrangler.jsonc` and offers exactly one way in: the `config` customizer. So the value travels in that child's **environment** — `PITHY_WORKER_ORIGIN`, declared in `@pithy-sh/core`'s `worker/identity.ts` beside `ENVIRONMENT_VAR`, because `pithy dev` writes it and `@pithy-sh/vite` reads it and those two packages cannot import each other — and `devWorkerConfig()` turns it into the binding:
  
  ```ts
  cloudflare({ config: devWorkerConfig() })
  ```
  
  `pithy init` scaffolds that line. An existing project adds it once; there is no way around that, because the customizer lives in the adopter's `vite.config.ts` and nothing else can reach the Worker's vars.
  
  **Two carriers, one value.** `ownOriginFor` is what both the argv path and the environment path read, so they cannot drift — and a capability host is exempt from both by one function rather than by a condition repeated at each. Its `BASE_URL` stays the *app's* origin, because a host holds no public route and a verification link it mails has to arrive back at the app.
  
  **Per child, which is why it could not go in the shared table.** `buildWorkerEnv` is built once for every child: `<STEM>_ORIGIN` is the same table of *other people's* addresses for everybody. "Where do I answer" is the one fact that differs per child, so `childEnvFor` adds it to that child's environment and to no one else's.
  
  Outside `pithy dev` the helper contributes nothing and the declared value stands — which is what a deployed environment wants, since `applyDomains` generated it from `domains`. It never invents an origin; it only passes on one that was allocated.
  
  Verified end to end against `pithy-sh/dashboard` in a checkout allocated block index 2: the seed registered the self-connection at `http://localhost:8827`, the Worker minted `iss: http://localhost:8827`, and `GET /control-plane/manifest` answered **200** with the composed capability list. Before this it answered 401.

- [#76](https://github.com/pithy-sh/pithy/pull/76) [`dd224b1`](https://github.com/pithy-sh/pithy/commit/dd224b1aeffcb0bc9b0c105015acc5b460817d94) Thanks [@kingmesal](https://github.com/kingmesal)! - Fix two migration-order collisions that broke `pithy migrate`.
  
  Migration orders must be unique per database. `auth` and `media` both claimed 300, and `rating` and `ledger` both claimed 600 — so `pithy migrate` threw `duplicate migration order` for any project composing either pair. Storing media against an identity is the ordinary case, so the first pair broke most projects that used both.
  
  Media moves to 350, after the auth tables its records reference. Ledger moves to 650. Nothing has been released, so no applied migration key changes.
  
  The reason these survived is that every test composed synthetic capabilities and none composed the real set — the check in `createMigrationRegistry` only fires when a project actually pairs the two. A meta-test now reads every declared order out of the tree and fails on a duplicate within a database, and fails again if a new capability declares an order without registering it.

- [#85](https://github.com/pithy-sh/pithy/pull/85) [`3c8ffb3`](https://github.com/pithy-sh/pithy/commit/3c8ffb30480595354e83447c8dda2e2e9611f4a1) Thanks [@kingmesal](https://github.com/kingmesal)! - `@pithy-sh/wallet` is now `@pithy-sh/ledger`.
  
  A wallet sitting next to a payments capability invites the wrong inference — that a verified purchase tops up the wallet. It does not, and it never will: the two share no seam. `ledger` is what the thing has always been. The README's first line said so, the domain module said so, the migration said so. Only the package name did not.
  
  The rename is total. Package `@pithy-sh/ledger`, capability `ledger`, tables `pithy_ledger_*`, migration namespace `ledger`, error codes `ledger/*`, admin scope `ledger:admin`, routes under `/ledger`. `@pithy-sh/multiplayer`'s wager seam follows: `WalletEffect` is `LedgerEffect`, `applyWalletEffects` is `applyLedgerEffects`. The migration order stays 650 — renumbering a released capability re-runs its migrations, so the constant was renamed, never renumbered.
  
  Two names that stuttered under the new one are resolved. The migration is `ledger_0001_accounts`, named for the tables it creates, composing to `0650_ledger_0001_accounts`. The primitive moves up to `@pithy-sh/ledger/src/ledger` and is `openLedger(env.DB)`, so it no longer collides with the `ledger()` capability factory.
  
  Nothing had been published, so there is no deprecation path and no adopter carrying `pithy_wallet_*` tables. That window closes at the first release; this is the last cheap moment to do it.
  
  **Any database that already ran the old migration needs resetting.** The composed key moved from `0650_wallet_0001_ledger` to `0650_ledger_0001_accounts`, and Kysely refuses to migrate a database whose bookkeeping names a migration the provider no longer offers — `pithy migrate` fails with `corrupted migrations: previously executed migration 0650_wallet_0001_ledger is missing`. Nothing published is affected; what is affected is a dev machine or a preview environment migrated before this landed. Locally, delete the project root's `.wrangler/state` and migrate again — it is dev data, and no `down` exists for a key this branch no longer ships. For a provisioned feature environment, tear it down and re-provision.

- [`353d559`](https://github.com/pithy-sh/pithy/commit/353d559bbbbd9eb5ef85887f4ed52bcc6d501dd9) Thanks [@kingmesal](https://github.com/kingmesal)! - Pithy can cut a release, and a release says whether it mattered.
  
  There was no release process. The root `release` script exited 1, no workflow published anything, and a Changeset carried a semver bump and a summary — neither of which says whether a patch closed a token-reuse hole or fixed a log typo. Both are `patch`, and anyone asking "should I upgrade urgently" had to read every note in between and judge.
  
  `.github/workflows/release.yml` is the pipeline: started by hand, gated on the full suite, versioning through Changesets, publishing over npm trusted publishing with provenance, tagging, and reporting what shipped. `dry_run` versions and prints the plan without publishing anything.
  
  A security-relevant change now says so where it is written — a `Security:` line in the changeset body naming **what the exposure was**, which is a different sentence from the note describing the fix. In the body rather than the frontmatter, because `@changesets/parse` reads every frontmatter key as a package name. Visible on purpose: it flows into `CHANGELOG.md`, so git becomes the durable record once the changeset files are consumed.
  
  Each release emits one record per package, with the version already split into components so a comparison is a column predicate rather than semver logic in SQL. Collected around `changeset version` rather than after it, because that command deletes the files the notes live in. The write to the dashboard is configured and off until the dashboard exists, and it can never fail a release — so `replay` rebuilds the records from the CHANGELOGs and the tags, idempotent and keyed on package and version. Verified against this repository's own 381 changesets: replay reproduces all 22 live records byte for byte.
  
  `bun run release:local` cuts the one release CI cannot: npm attaches a trusted publisher only to a package that already exists, so the first version of each package is published from a laptop under `npm login`'s two-hour session — no stored token, nothing to rotate. It refuses a checkout that is not ready and says every reason at once, and `--dry-run` versions the packages, prints what would ship, and puts the tree back exactly as it was.
  
  Every published package now declares `repository`, without which npm generates no provenance at all — silently, and it also declares `files`. Nothing did before, so `npm publish` took whatever git did not ignore: half of `@pithy-sh/core`'s tarball was its own test files, and `@pithy-sh/payments` shipped 93 of them while declaring a `files` field that listed what to include and never the negation that leaves tests out. Two gates hold it now — one on the manifests, one on the packed artifact, because `files` does not fail on a missing path and a manifest named but absent is a capability `pithy add` cannot see.
  
  **Only `main` can publish, and only the release step holds the key.** An npm trusted publisher matches on repository and workflow filename and has no branch field, while `workflow_dispatch` runs the workflow definition from whichever ref it is pointed at — so anyone able to push a branch could have run a rewritten `release.yml` and published all 22 packages, with genuine provenance making the result look more trustworthy rather than less. A protected `npm-publish` environment pins the ref, and every trusted publisher is registered against it. The gates run in a second job holding `contents: read` and no OIDC, so the publish credential is never in the same process as the test suite.
  
  The spelling gate reaches the prose that ships. `.changeset/*.md` becomes `CHANGELOG.md` inside the tarball, and it was outside the gate's scope — 112 en-GB spellings were queued to reach adopters on the first release. `scripts/` and `.github/` came in with it, the sweep is done, and the boundary that deferred it is gone.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - A dev secrets file that will not parse is its own diagnosis, and doctor says nothing else.
  
  `pithy doctor` already withheld `missing` and `undeclared` on an unparseable file: both are decided against what the file states, and a file that will not parse states nothing. `misplaced` was not withheld, and it is decided the same way — by comparing each `.dev.vars` copy with the envelope the file holds. With no envelope to compare, every copy fell through to `unmoved`, and the report told the adopter to go move pithy's own injected lines.
  
  That is the one action that breaks dev before [#153](https://github.com/pithy-sh/pithy/issues/153) lands, recommended by the same run that had just said the file was broken. Now a project with an unreadable file hears exactly one sentence about it.

- [#188](https://github.com/pithy-sh/pithy/pull/188) [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6) Thanks [@kingmesal](https://github.com/kingmesal)! - The filesystem races Node cannot close are written down, so the next reader finds a decision rather than an oversight.
  
  `docs/ACCEPTED-LIMITS.md` records six of them: the `lstat` → `readlink` window in `resolveWritePath`, the inode check → `rename` window in `ensureUnswapped`, a pre-positioned file we own reaching `adoptableModeOf`, a bind mount that resolves inside the project and carries `removeScaffoldPath` out of it, Windows having no uid to compare, and the source-text half of the tripwires. Each names the function rather than a line, because a line number in a document is wrong by the next commit.
  
  It states the threat model that decides how much they matter — every one needs an attacker who can already write to the project directory, and that attacker already has code execution through `postinstall`, a git hook, or `pithy.config.ts`. The bar these fail is relevance, not severity.
  
  Two blockers were re-checked rather than repeated. Biome does ship `style/noRestrictedImports` and per-path `overrides`, so the tripwires stay a test because the rule is a conjunction Biome cannot express, not because the feature is missing. And `typescript@7.0.2` ships `unstable/ast` and `unstable/sync` — what it has no equivalent of is a string-to-AST parser, which is the thing an AST rule would need.
  
  It also lists what was **not** accepted, with the issue behind each, so the record cannot be read as a shrug.

- [#225](https://github.com/pithy-sh/pithy/pull/225) [`128f0d3`](https://github.com/pithy-sh/pithy/commit/128f0d32907cbcc3856c38dc4b2d590e1423b156) Thanks [@kingmesal](https://github.com/kingmesal)! - Twenty refusals named a remedy their `catch` could not know.
  
  [#207](https://github.com/pithy-sh/pithy/issues/207) fixed one: a `pithy.config.ts` that would not load told every adopter to run `bun install`, whether the failure was a missing dependency or a stray brace. The survey it asked for found twenty more of the same shape — a `catch` reachable by more than one underlying failure, whose `action` names one specific remedy. A wrong action is worse than no action, because it is followed.
  
  Fourteen were the identical line in seven capability loaders: several `import()` calls in one `try`, and `action` was always ``Run `pithy add <cap>` ``. That is wrong precisely when the capability **is** installed and one of its own transitive dependencies is not — [#207](https://github.com/pithy-sh/pithy/issues/207)'s bug, one level down the graph. `classifyCapabilityLoadFailure` now decides between the capability being absent, a dependency of it being absent, the package being present and broken, and not knowing — and the last of those names no remedy at all.
  
  The other six each answered their own way. `pithy feature`'s registry and manifest readers said *check permissions* for every errno that is not `ENOENT`, including a directory sitting where the file belongs. `resolvePortsRegistryPath` said *run pithy from inside a git repository* to a machine with no `git` on `PATH`. `pithy ui`'s `package.json` reader and `pithy add --eject`'s manifest reader each wrapped a read and a parse in one `try` and asserted absence — `pithy ui` also merged into whatever parsed, so a `package.json` holding `[]` would have been written back as an array with dependencies hung off it. The dashboard client answered a timeout, a DNS failure, a refused port, an expired certificate, a 401 and a 500 with *check the dashboard origin with --origin*. `@pithy-sh/vite`'s config loader carried [#207](https://github.com/pithy-sh/pithy/issues/207)'s defect verbatim and now classifies the same four ways.
  
  Everything that reads a cause is duck-typed. The `bin` ships on Bun, whose `ResolveMessage` and `BuildMessage` are not `instanceof Error`, and vitest runs on Node — so an `instanceof` gate passes the whole suite and drops the parser's sentence on the only runtime adopters use. That is how [#207](https://github.com/pithy-sh/pithy/issues/207) shipped its first implementation, and it is why the classifiers are exported and tested directly against both runtimes' real shapes.
  
  The rule is written down in `docs/CONVENTIONS.md`: **if a `catch` can be reached by more than one underlying failure, `action` may not name a single specific remedy.** Classify, or hedge. `capabilities/manifests.ts` worked that out first and left it in a comment in one file, where it stayed. Twenty is why it is a convention now and not a twenty-first patch.

- [#232](https://github.com/pithy-sh/pithy/pull/232) [`67d2cc4`](https://github.com/pithy-sh/pithy/commit/67d2cc4633f0fd66e328092e2aabce1dead48713) Thanks [@kingmesal](https://github.com/kingmesal)! - A `pithy.config.ts` with two syntax errors stops classifying worse than one ([#223](https://github.com/pithy-sh/pithy/issues/223)).
  
  [#207](https://github.com/pithy-sh/pithy/issues/207) taught a config that will not load to name its own cause: a missing dependency says `bun install`, a
  stray brace says where the file is broken. It worked for a file with **one** diagnostic. Bun hands one
  diagnostic over bare and **two or more inside an `AggregateError`**, and a stray brace cascades — a single
  missing `}` produced four — so the shape [#207](https://github.com/pithy-sh/pithy/issues/207) fixed is the rarer one. The wrapper's `Object.keys` is empty
  and its message is `4 errors building "<path>"`, which matched nothing the classifier looks for, so the
  commonest syntax error in the world fell through to *the config threw while loading, run the file
  directly*. The line and column were in hand and thrown away.
  
  ```
  Before:  The config threw while loading. Run the file directly to see what it throws.
  After:   The config does not parse: Expected identifier but found ";". Line 4, column 1.
           Fix the file — installing dependencies will not help.
  ```
  
  **The second import of the same broken file is a different error again**, and that one is what
  `pithy doctor` renders. Bun caches a failed module and re-throws the wrapper with its `errors` gone —
  count and path, nothing else — so unwrapping cannot help, and `doctor` loads the root config twice by
  design, because resolving the project's Cloudflare account ([#206](https://github.com/pithy-sh/pithy/issues/206)) reads it before the report does. The
  wrapper's own message is enough to know a build ran and produced diagnostics, so it is named a parse error
  with no reason and no position rather than mis-blamed on the config's runtime. Nothing else degrades this
  way: a `ResolveMessage`, a bare `BuildMessage` and a config's own `Error` are identical on every import.
  
  `@pithy-sh/core` gains `src/error/cause.ts` — `rootCause`, `isBuildFailureWrapper`, and the duck-typed
  `prop` both are built on. Three classifiers read this failure (`cli`'s `classifyConfigLoadFailure` and
  `classifyCapabilityLoadFailure`, and `vite`'s `classifyWorkerConfigFailure`, which restates the first
  because the plugin must not depend on the CLI), and all three had got the same runtime wrong. What they
  share now is **what Bun does to an error on its way out** — a fact none of them can derive locally, and
  the only part they cannot be allowed to disagree about. The refusals stay their own; they are not the same
  sentence and never were. `@pithy-sh/vite` still depends on `@pithy-sh/core` alone.
  
  Nothing an adopter can read changed shape at the boundary [#207](https://github.com/pithy-sh/pithy/issues/207) drew: `message` is still exactly
  `Could not load <path>.`, and `action` still carries no newline, no ANSI escape, no stack frame and no
  absolute path — asserted per cause, wrapper included, because a build diagnostic is a multi-line colored
  box quoting the file.
  
  [#207](https://github.com/pithy-sh/pithy/issues/207) survived its own Bun testing because the repro used one deliberate typo. The suite now spawns Bun,
  imports a config missing one brace, and asserts the wrapper it really gets — twice, so both shapes are
  pinned. A Bun that stops wrapping fails that test instead of silently restoring this bug.

- [#225](https://github.com/pithy-sh/pithy/pull/225) [`128f0d3`](https://github.com/pithy-sh/pithy/commit/128f0d32907cbcc3856c38dc4b2d590e1423b156) Thanks [@kingmesal](https://github.com/kingmesal)! - The source walker can be told to enter a dotted directory, and the license audit's reach is checkable.
  
  `sourcePaths` skips dotted directories, and that rule is what keeps `.smoke-*`, `.e2e-*` and `.worktrees/` out of every tripwire in this repository. It had no opt-out, and `keep` narrows which *files* are taken while nothing widened which *directories* are entered. `dotted: true` is that opt-in — **off by default, so every existing caller keeps the rule protecting it**, and it widens the dotted rule and nothing else: dependencies, build output, the caller's own `skip`, the vendored `packages/cli/templates` copy and a symlinked directory are all still refused with it on.
  
  That matters for the shape of question the license audit asks. It is not asking about this tree's source; it is asking whether every file a template *ships* carries the right header, and a template that grew a `.vscode/`, a `.husky/` or a `.github/` would ship every file in it unchecked while the audit reported clean. No template holds a dotted directory today — two dotted files, which were never affected — so this is latent rather than live, and it is the shape this repository keeps producing: a gate whose reach is narrower than the rule it enforces.
  
  **Both walks in `tooling/license-headers` do enter one, and now something says so.** `audit.test.ts` plants a stamped file inside `packages/ui-react/templates/.vscode/` and `templates/starter/.husky/deep/` and requires both reported as `unexpected-header`; a second plants an unheadered `packages/core/src/.generated/client.ts` and requires `missing-header`; `workspace.test.ts` asserts the same reach directly. Each fails if either walk starts skipping a dotted directory. Without that, the next narrowing is invisible again.
  
  **One reason in the exception list is corrected, and this time it leaves.** [#202](https://github.com/pithy-sh/pithy/issues/202) said `audit.ts` could not use the shared walker because of the `templates` skip; [#211](https://github.com/pithy-sh/pithy/issues/211) checked that and found it false — the primitive skips `packages/cli/templates` by path and nothing else, and that path is a byte-for-byte copy existing only between `prepack` and `postpack`. [#211](https://github.com/pithy-sh/pithy/issues/211) recorded the real blocker, the dotted-directory skip, and it is closed here. What keeps that walk separate now is direction alone, the same reason as its neighbor: `tooling/license-headers` is the gate that stamps `packages/cli`'s own headers and it runs in `lint-staged` on every commit, so making the linter a dependent of the largest thing it lints points the graph backwards.

- [#237](https://github.com/pithy-sh/pithy/pull/237) [`96e5f51`](https://github.com/pithy-sh/pithy/commit/96e5f5120fd496665bb1019d8465183ae9e02e5a) Thanks [@kingmesal](https://github.com/kingmesal)! - A file cannot carry a character review is unable to see.
  
  [#216](https://github.com/pithy-sh/pithy/issues/216) gated the one class of invisible character git itself notices: a byte that makes a file binary, so
  its diff never renders. This is the other class — characters git renders perfectly happily, and a
  reviewer still cannot see. **No committed file may hold a bidirectional control, or a C0 control other
  than tab, newline and carriage return.**
  
  **U+202E is why it is worth a gate.** A right-to-left override reorders how the text after it *displays*
  without changing a byte of what the compiler reads — the Trojan Source technique (CVE-2021-42574).
  Source that says one thing to a human and another to `tsc`. This repository is the right kind of target:
  the kit is MIT and public, adopters run `pithy` against their own Cloudflare accounts, and the CLI mints
  and reads credentials. An override landing in a template, a generated config line or a capability
  manifest would be invisible in exactly the review that is supposed to catch it. The bidi set is the one
  rustc's `text_direction_codepoint_in_literal` lint uses: U+202A–U+202E, U+2066–U+2069, U+200E, U+200F,
  U+061C.
  
  **The first run found ten, across five files, and only two were meant.** The override and the BEL in
  `packages/testers/src/nudge/copy.test.ts` are deliberate input to the suite that proves hostile control
  characters never reach a nudge body — the right thing to test, and the two occurrences [#221](https://github.com/pithy-sh/pithy/issues/221) was filed
  on. The other eight were a raw ESC nobody intended: seven in an esbuild error fixture copied between
  three packages, and **one in shipped source.** `@pithy-sh/vite`'s ANSI-stripping regex held the byte
  where two other copies of the same pattern spelled the escape — drift, in a filter, that no review could
  have seen. [#228](https://github.com/pithy-sh/pithy/issues/228) consolidated the three copies into `@pithy-sh/core` and took it with them.
  
  That is the argument, no longer hypothetical: **the repository had no way to tell the deliberate two
  from the accidental eight.** It is [#216](https://github.com/pithy-sh/pithy/issues/216)'s argument about a NUL, which found two more the moment it
  looked.
  
  `copy.test.ts` keeps its coverage and builds both characters — `String.fromCharCode(0x202e)` — exactly
  as [#216](https://github.com/pithy-sh/pithy/issues/216)'s gate builds its NUL. The input is byte-identical; only the spelling changed.
  
  **The scan reads the whole file, and the file set is git's index**, for [#216](https://github.com/pithy-sh/pithy/issues/216)'s reasons. The first one
  matters more here: git decides binary from the first 8000 bytes, so a gate that asks git turns itself
  off as a file grows, and there is nothing about an override that confines it to a file's first page.
  
  The exception list is empty and should stay that way: a file that needs one of these as input builds it.
  Seven ESC bytes across three test fixtures are written down as debt instead, each with what it costs,
  on a list that only shrinks and that fails if a path on it is quietly fixed or deleted.
  
  Proved by planting: an override and a raw ESC in a committed file each fail the gate with the path and
  the byte offset. Every refused character is a number in the gate, and constructed where one is needed —
  writing a test about an override is the easiest way to put one in the test file, and unlike a NUL, one
  that landed there would reorder the line a reviewer was reading it in.

- [#237](https://github.com/pithy-sh/pithy/pull/237) [`96e5f51`](https://github.com/pithy-sh/pithy/commit/96e5f5120fd496665bb1019d8465183ae9e02e5a) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy email provision` half-configured mail routing and reported success.
  
  Inbound routing was wired only when all three of `--routing-zone`, `--inbound-address` and `--app-worker` were present. With one or two it set nothing and carried on — no refusal, no warning, exit 0. Two flags of three looks like success, and nobody discovers otherwise until somebody replies to a message and the mail goes nowhere.
  
  It refuses now, naming the flags that are missing, and it refuses *first* — before the project name, the credentials, and every Cloudflare call, so a typo costs nothing and provisions nothing. `pithy support` has made this decision correctly all along; this is one command adopting its sibling's rule.
  
  `pithy testers` swallowed loader failures. `buildEnqueue` and the provisioner's sending-identity block both ended in a bare `catch { … undefined }`, so an `@pithy-sh/email` that was installed and broken was indistinguishable from one that was absent: the run reported `sends: false` and printed *"no email capability is configured in this project"* about a capability the adopter had installed. That sentence is right for one of the four failures the catch admitted and wrong for the three that mean the package is right there — a dependency that will not resolve, an export map that does not, and source that will not parse.
  
  Both now go through `classifyCapabilityLoadFailure`, per `docs/CONVENTIONS.md` §Refusals. Absent is still the quiet answer, because email really is optional to a roster run; everything else refuses and says which it was. The classifier is exercised as a pure function against both Node's and Bun's cause shapes, since the `bin` runs on Bun and Bun's resolver errors are not `instanceof Error`.

- [#188](https://github.com/pithy-sh/pithy/pull/188) [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6) Thanks [@kingmesal](https://github.com/kingmesal)! - The gates that assert about other packages' files run on the PRs that change those files.
  
  `--affected` maps a changed file to its owning package and that package's dependents. That is the
  whole model, and a test asserting about **another** package's files is invisible to it.
  `packages/cli` is no dependent of `packages/leaderboard`, so editing
  `packages/leaderboard/pithy.manifest.json` planned `leaderboard, multiplayer` — measured, `count: 2`
  — and the sweep in `capabilities/reconcile.test.ts` holding every shipped manifest default to 120
  columns did not run on the change it exists to gate. Green, and unverified.
  
  That is the second time this shape landed. [#148](https://github.com/pithy-sh/pithy/issues/148) was the same defect on `templates/starter`, closed by
  hardcoding `^templates/` in the workflow, and this one was found on the branch that closed it — a
  hand-maintained list being another place to forget is not a hypothetical here, it is the history.
  
  So nothing is hardcoded now. `.github/scripts/crossPackageReads.ts` derives the mapping from the
  tests themselves on every run: it resolves the relative-path literals in each package's test files
  and keeps the ones landing outside the package that owns them. Eight paths, one package, no list —
  `packages/leaderboard/pithy.manifest.json` now plans `cli, leaderboard, multiplayer`, and
  `templates/starter/pithy.config.ts` still plans `cli`. A read added tomorrow is planned tomorrow.
  
  The resolved path has to exist on disk, which is the rule separating a path a test reads from one it
  rejects: `testers/src/crypto/token.test.ts` feeds `"../../../etc/passwd"` to a traversal guard as
  hostile input and never opens it.
  
  Not turbo's own knobs, and this was measured on turbo 2.10.7 rather than assumed.
  `inputs: ["$TURBO_ROOT$/packages/*/pithy.manifest.json"]` on the CLI's `test:node` leaves the
  affected set byte-identical — `--affected` never reads task inputs. `globalDependencies` does reach
  the change mapper, but only for files no package owns: `templates/**` there works and escalates to
  all 23 packages, while `packages/*/pithy.manifest.json` is ignored outright because those files
  already have an owner. Turbo has no way to say "this path belongs to that package's tests".
  
  `packages/cli/src/ci/crossPackageReads.test.ts` holds the derivation to a written-down set of paths,
  so the next cross-package read is added by someone who meant to.

- [#225](https://github.com/pithy-sh/pithy/pull/225) [`128f0d3`](https://github.com/pithy-sh/pithy/commit/128f0d32907cbcc3856c38dc4b2d590e1423b156) Thanks [@kingmesal](https://github.com/kingmesal)! - Both scripts CI plans with are type-checked, and the constraint that keeps them runnable is asserted.
  
  `.github/scripts/` was covered by no `tsconfig`, so `turbo run typecheck` checked neither
  `planShards.ts` nor `crossPackageReads.ts`. Biome parsed them and CI ran them; nothing looked at a type.
  That was thin cover while both imported two `node:` builtins each, and [#211](https://github.com/pithy-sh/pithy/issues/211) ended it by giving
  `planShards.ts` an import **across the tree** into `packages/cli/src/ci/sourceFiles.ts` — a module three
  issues have now changed. The failure mode is specific: a rename there breaks the planner, and nothing
  says so until the `plan` job fails. That is the job which decides which tests run, and a gate that
  cannot be planned is a gate that does not run ([#148](https://github.com/pithy-sh/pithy/issues/148), [#173](https://github.com/pithy-sh/pithy/issues/173)).
  
  They are a fourth program in `packages/cli` now — `tsconfig.ciScripts.json`, alongside the second and
  third that exist for the same reason. **It lives there rather than at the repo root because this
  repository installs isolated rather than hoisted**: the root `node_modules` holds seven entries and
  neither `typescript` nor `@types/node` is among them, so a `tsconfig` in `.github/` would resolve its
  compiler and its `node` types from nowhere. `packages/cli` is where both are, and it is the package the
  scripts reach into, so the program that checks the import owns the module being imported.
  
  A deliberate type error in each script fails `turbo run typecheck`, and so does an arity change on the
  symbol `planShards.ts` imports across the tree — which is the acceptance criterion this exists for.
  
  **One seam had to be closed with it.** A turbo task's default inputs are the files in its own package,
  so editing `.github/scripts/planShards.ts` alone would have hit a cached `typecheck` and reported a pass
  on source it never compiled. `@pithy-sh/cli#typecheck` names those files as extra inputs. Measured both
  ways on turbo 2.10.7: with the entry, a byte changed in `planShards.ts` moves the task hash; without it,
  the hash is identical.
  
  **The program must not license an import the `plan` job cannot have.** That job runs before
  `bun install`, deliberately — a dry run reads the workspace manifests and nothing else — so the scripts
  may import builtins and relative paths and nothing else. A type check resolves a bare specifier through
  `node_modules` perfectly happily, which is exactly how a green typecheck could hand CI a script that
  throws before it plans anything. So the closure is asserted rather than assumed: every module reachable
  from either entry point, every specifier in each of the four spellings that reach a module, and the
  graph written down as well as derived. Three modules, five distinct specifiers, no bare one. Adding
  `import { z } from "zod"` to `planShards.ts` fails it by name.

- [#261](https://github.com/pithy-sh/pithy/pull/261) [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c) Thanks [@kingmesal](https://github.com/kingmesal)! - The binary and invisible-character gates see a file before it is committed.
  
  Both scanned `git ls-files`, which reads the index — so a file that exists and has never been `git add`ed was invisible to them. The pre-commit hook runs Biome on staged files rather than the suite, so the first scan that could see a new file was the one *after* the commit that tracked it. That is how a NUL byte reached `main` once already: not because the rule was wrong, but because the set it was quantified over did not yet hold the file.
  
  The listing now adds `--others --exclude-standard`. Everything `.gitignore` covers stays out, so this repository's own scaffolded fixtures are not findings, and what is left is a file somebody wrote and means to commit — which is the file the rule is about.

- [#195](https://github.com/pithy-sh/pithy/pull/195) [`10c65c5`](https://github.com/pithy-sh/pithy/commit/10c65c5be50dfec0c9f3d838fbed7e2b17c08319) Thanks [@kingmesal](https://github.com/kingmesal)! - `docs/CLI.md` describes the CLI that exists, and something fails when it stops.
  
  Three passages still described the `.dev.vars` symlink that [#154](https://github.com/pithy-sh/pithy/issues/154) removed: a shared file at the project root, a link into each `apps/<worker>/`, `pithy dev` re-making the links every run, and `pithy feature sync --skip-data` reconciling them. None of it exists. Each Worker's `.dev.vars` is generated from the machine-local sources — `dev.json`'s bootstrap values, then the root `.dev.vars.local`, then that Worker's own — so there is no link to wire, dangle, delete or detach, `pithy init` writes no `.dev.vars` at all, and `feature sync` touches none. An adopter reading those sections went looking for links that were not there.
  
  `pithy feature sync --help` stops promising something the command does not do. Its summary offered "ports, dev.vars, migrate + seed" and `--skip-data` offered to "Reconcile ports and dev.vars only" — both written before [#154](https://github.com/pithy-sh/pithy/issues/154), and both false since. `feature sync` touches no `.dev.vars` at all; each Worker's is generated by `pithy dev` from sources already on the machine. The two strings now say ports, and a developer whose bindings are missing is no longer sent to the command least able to help.
  
  `pithy doctor`'s `Secrets:` line names `pithy secrets edit` as well as the path. That file is outside the checkout, which is the point of it — and which means no editor's file tree reaches it and no `ls` in the project finds it. The line was the one place the toolchain named the path, and naming a path is not yet offering a way to open it. The same rule the `Alias:` line already follows.
  
  Two blocks that arrived undocumented are documented: `doctor`'s `manifests:` section under Project health, and the `manifestFaults` field `pithy add --list --json` and `pithy upgrade --json` both carry. `doctor`'s whole `--json` payload is specified now, having never been.
  
  Three of those four gaps landed within a week of each other with every documentation pin green, because the pins held the transcripts that existed rather than requiring one per feature. Three gates now ask the wider question, each derived from the code rather than from a list: every block label the renderer can print is named in §5.6, §5.6's `--json` sample carries exactly the keys the payload does, and every `--json` field of every command §5.7 specifies is named there. A payload assembled by spreading a typed object stays out of reach of the last one — no key is visible where it is written — and the gate says so rather than reporting a pass over what it could not read.

- [`79edd0a`](https://github.com/pithy-sh/pithy/commit/79edd0a88584a7ba005b7008282fc49a2107efd3) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy token mint`/`rotate` now honor every repeated `--permission` flag (citty kept only the last, silently dropping the rest). `pithy remove` prints honest guidance for leftover tables — naming the `pithy_<cap>_*` tables to drop and pointing at `--drop` for next time.

- [#220](https://github.com/pithy-sh/pithy/pull/220) [`b37e6c2`](https://github.com/pithy-sh/pithy/commit/b37e6c2ed52a8d1c506393977b06de6027fade36) Thanks [@kingmesal](https://github.com/kingmesal)! - A project name is validated where it becomes a path segment, not at every call site that happens to have normalized it.
  
  `devSecretsDir` and `devPreferencesPath` joined a project name into `<config>/<project>/` with the rule that the name was safe to put in a path living at each caller. **Nothing was broken**: every caller passes a name already through `requireProjectName` or `kebab`. This is the step that keeps it that way.
  
  That is the [#183](https://github.com/pithy-sh/pithy/issues/183) shape — [#171](https://github.com/pithy-sh/pithy/issues/171) narrowed a manifest's default values, [#174](https://github.com/pithy-sh/pithy/issues/174) an option's key and describe, [#183](https://github.com/pithy-sh/pithy/issues/183) the capability's own name: three rounds for one rule that was never stated where it belonged. And the reason each caller here is safe is that it *happens* to have normalized earlier, which is a property of the call graph. [#206](https://github.com/pithy-sh/pithy/issues/206) added a caller to this family within a day of the last one.
  
  Worth closing while it is theoretical because of what that directory now holds: `secrets.jsonc`, `dev.json`, `tokens.json`, and since [#206](https://github.com/pithy-sh/pithy/issues/206) the account-scoped credentials beside it. The gates that guard project writes do not reach it — `ensureScaffoldPath` guards writes *inside a project*, and this path is outside every checkout. There is no second line of defense.
  
  Both functions now resolve through one door, `projectConfigDir`, which validates in two halves because a name arrives two ways ([#206](https://github.com/pithy-sh/pithy/issues/206)'s phrasing). `assertValidProjectName` is read *after* kebabbing, deliberately: `Acme Corp` is a legal project name because it becomes `acme-corp`. So it is a statement about the slug, not about the string in hand — `My/Project` passes it whole, and joined verbatim it is two path segments. The second half is that the value **is** its own normalized form, so the typed name and the slug are held to one rule instead of the rule being true of only one of them.
  
  A gate states the invariant: **no config string is joined into the config directory without passing a validator**. It is stated about the segment rather than as a list of the two joiners known today, since enumerating is what produced the second and third instance of every other class of this here. What it carries instead is a list of *validators*, each with the argument that it is one — a list that grows when somebody makes a new kind of string safe, not when somebody writes a new join.

- [`309a384`](https://github.com/pithy-sh/pithy/commit/309a38476c57f4d33e01f67cc08f06436bf292e2) Thanks [@kingmesal](https://github.com/kingmesal)! - New in `@pithy-sh/core`: a two-mode `Logger`. Mode one unifies local CLI and Worker diagnostics — human-readable, or `--json` for agents. Mode two emits structured, request-correlated records with Cloudflare Workers Logs on by default and a tail/Logpush hook. Capabilities resolve `c.var.log` instead of calling `console`, and the `@pithy-sh/audit` recorder now logs through it.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - A dev secret is delivered to the Worker, or the run says it was not.
  
  `writeDevVars` became the one writer so a value could not be quoted wrong or land in a file nothing opens. It still had three ways of not arriving, and all three were silent.
  
  **A feature worktree got nothing.** `pithy feature create` and `pithy worker add` build one shared `.dev.vars` for the whole repo: the worktree root and every worker inside it are symlinks at the main checkout's file. The atomic write renamed a new file over the root's link — cutting the worktree off the shared file — and left every worker pointing at the untouched original. Verified against a real worktree: `pithy feature create`, seed, then `wrangler dev`, and the Worker served the superseded secret while the result read `written: ["auth-session-secret"], shadowed: []`. The write now follows the link to the file it names, and each worker's link is resolved and compared against the file that was written. Same worktree, same command: the Worker serves the new value and the sharing survives.
  
  **A failed `symlink()` was swallowed** and the directory counted as linked regardless — a delivery that did not happen, reported as one. It is now named, with the reason, in `undelivered`, which `pithy dev`, `pithy add` and `pithy seed` all print.
  
  **A refusal is fail-closed.** A value no quoting survives used to leave the superseded line in `.dev.vars` — the only place dev reads until [#153](https://github.com/pithy-sh/pithy/issues/153) — so the Worker kept signing with the old secret while every report said the value was replaced. The stale line goes with the refusal, and the refusal says so. A Worker that will not start beats one quietly running on a secret nobody thinks is current.
  
  And the encoder's own tests never ran through the writer, so reintroducing the exact truncation left the whole suite green. Every hostile value is now round-tripped through `writeDevVars` and read back out of the file.
  
  The raw `upsertDevVars` — unquoted, at whatever path, delivering to nobody — is deleted. It was the obvious thing the next producer would reach for, and it had no callers left.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - Every dev secret is encoded for `.dev.vars`, and reaches the Worker that reads it.
  
  wrangler parses `.dev.vars` with dotenv, whose unquoted grammar ends at the first `#`. A value with one
  in it was truncated silently and failed at the first request looking present. And the line was written
  to the project root, which `pithy dev` never gives the Worker: wrangler runs in `apps/<worker>` and
  reads the file beside its own config. One writer now does both, verified against wrangler's own parser.

- [#232](https://github.com/pithy-sh/pithy/pull/232) [`67d2cc4`](https://github.com/pithy-sh/pithy/commit/67d2cc4633f0fd66e328092e2aabce1dead48713) Thanks [@kingmesal](https://github.com/kingmesal)! - The CLI reference is one page per command, and the gate that holds a page to the payload it documents now reads every one of them ([#223](https://github.com/pithy-sh/pithy/issues/223)).
  
  `docs/CLI.md` was 1577 lines organized by topic, and a handful of commands had a section at all. Nineteen commands were specified nowhere, which is a strange state for a reference about to be published. So the document splits: `docs/CLI.md` keeps what every command shares — the command shape, the flag conventions, the alias, the output styling, the help text, the update notifier — and indexes twenty-five pages under `docs/commands/`, one per command, each carrying the same six sections.
  
  Nothing was rewritten to get there. The four sections that already existed — `doctor`, `dev`, `ui`, `seed` — moved with every transcript byte for byte, because those transcripts are pinned and the pins are what makes them trustworthy. A pointer sits where each section was, so the thirty-odd citations of `docs/CLI.md §5.6` and `§6.2` in this repo's own source still land somewhere true.
  
  **The gate is the point of the exercise.** [#186](https://github.com/pithy-sh/pithy/issues/186) held a section to naming every `--json` key of the commands it specified, and enrollment was the mechanism: a section that documented a payload had to document all of it, and a command nobody had written about was free. That property survives the split with a filename in place of a sentence. A command page that specifies `--json` names every key written at that command's call sites; a command with no page was not failed by it, right up until the last page landed — and now that they all have, `every command has a page` is a check rather than an intention.
  
  What the scan cannot read is named rather than implied. Thirty of sixty-five `formatJsonLine` sites build their payload by spreading a typed object, where no key exists at the call site; four commands pass something the object pattern cannot parse at all; three write nothing it can read. Those three lists are asserted against the scan itself, so the honesty cannot decay into a stale paragraph — a command that changes shape fails until the list agrees with it again.
  
  It found one thing on the way in. `pithy seed --json` writes `formatJsonLine({ ...report, devSecrets })`, and `devSecrets` had never been documented — nor pinned, because the pin rendered `{ ...report }` and compared that, so the one key written outside the report was the one key neither the doc nor its test could see. The sample carries it now, and so does the pin.

- [#188](https://github.com/pithy-sh/pithy/pull/188) [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy doctor` prints the `Secrets:` line on every run, terse report included.
  
  The line sat inside the block the terse report suppresses, so a healthy project never saw it — while three comments, `docs/CLI.md`, and [#156](https://github.com/pithy-sh/pithy/issues/156)'s own acceptance criterion all said it printed always. It is the one line in the report that nothing else can tell you: since [#156](https://github.com/pithy-sh/pithy/issues/156) the dev secrets file lives outside every checkout, nothing in the project names it, and `ls` will not find it. A report that omits it leaves an adopter with no way to find the file at all, and "where is it" is not a complaint for the terse report to swallow.
  
  It also carries the only rename trail. `devSecretsFile` is deliberately not a term in the terse predicate, so a project whose *only* anomaly is a renamed or duplicated config directory renders terse — and the trail was unreachable in exactly the case it was written for.
  
  The line's content is now built once and rendered twice: padded beside `Config dir:` and `State file:` in the verbose report, and on its own — same position, unpadded, nothing to align against — in the terse one. `docs/CLI.md`'s terse transcript prints it too, still pinned to the renderer by `doctorDocs.test.ts`.

- [#220](https://github.com/pithy-sh/pithy/pull/220) [`b37e6c2`](https://github.com/pithy-sh/pithy/commit/b37e6c2ed52a8d1c506393977b06de6027fade36) Thanks [@kingmesal](https://github.com/kingmesal)! - One unreadable rc file no longer costs the whole `pithy doctor` report.
  
  `doctor` read the shell rc file with no catch, so a `~/.bashrc` with the wrong mode, a dangling symlink, or an `EIO` threw out of `buildDoctorReport` and took **everything** with it: Cloudflare reachability, the secrets paths, project health, dev secrets. The least important line in the report cost every other line. [#203](https://github.com/pithy-sh/pithy/issues/203) made that failure legible — a `PithyError` naming the file rather than a bare `EACCES` — and it was still a failure.
  
  Catching it to `false` is not the fix, which is why [#203](https://github.com/pithy-sh/pithy/issues/203) stopped where it did. `Alias: not installed` about a file nothing could read is a lie, and the adopter's next move on reading it is `pithy alias`, which fails on the same file. So the field is tri-state, and the third state names the file:
  
  ```
  Alias: unknown — can't read ~/.bashrc. Fix that first; `pithy alias` reads the same file.
  ```
  
  It keeps the report verbose, because "I could not check" is worth the ink, and it never fails the exit — toolchain state does not. In `--json`, `alias` is an object rather than a string: `state` (`installed`, `not-installed`, `unknown`), `rcPath`, and `reason` — the refusal's own sentence, and never a byte of the file's contents, since an rc file is where a developer keeps `export GITHUB_TOKEN=…`.
  
  The rule this restores is written in `doctor`'s own source, and the rc read was the one place it was not held: **a diagnostic has to work in the environment it diagnoses.** Every other read in the command already degrades. The one remaining exposure was not a read at all — `doctor` *writes* its notifier cache, and a config directory that will not take a write is exactly the machine somebody runs `doctor` on. That write is bookkeeping for the next run and is now discarded on failure like everything else. Every other file the report touches was made unreadable in turn against a real scaffold, and the report still renders.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy doctor` describes the dev-secrets transition instead of arguing with it.
  
  It named every `d1` secret in `.dev.vars` and said "Delete that line" — including the copies pithy
  writes itself on every `pithy dev`, and deleting one is what breaks dev until [#153](https://github.com/pithy-sh/pithy/issues/153). The three cases are
  now told apart by comparing the copy with what the seeder would write.

- [#191](https://github.com/pithy-sh/pithy/pull/191) [`16163db`](https://github.com/pithy-sh/pithy/commit/16163dbc7ef1e4a2f01410edc94253f406fcd503) Thanks [@kingmesal](https://github.com/kingmesal)! - `ensureOurs` argues from arrangements that still exist. Two of its three did not.
  
  The docstring justified following a symlink at all with three worked examples. Two of them described a repository that is gone: `apps/<worker>/.dev.vars` as a link to a shared project file, and a worktree's root `.dev.vars` as a link to the main checkout's, made by `scripts/worktree.ts`. [#154](https://github.com/pithy-sh/pithy/issues/154) replaced the first with generation and removed the second, along with the `vars:local` task the same paragraph cited. Nothing in this repository creates a symlink now.
  
  A correct rule arguing from cases a reader cannot find is how a correct rule comes to look unjustified, and gets weakened by someone tidying up. So the citations are replaced, not the rule.
  
  What replaces them is stronger than the examples were. Because the kit makes no links at all, every link the walk can meet is the adopter's own — beside a planted one that is indistinguishable from it by destination. There is no arrangement of ours left to recognize by shape. And location cannot classify either: the writes that land in `<config>/<project>/` are outside every checkout by design ([#156](https://github.com/pithy-sh/pithy/issues/156)), so there is no project root available to contain to, and one that existed would refuse the adopter's link along with the planted one.
  
  [#146](https://github.com/pithy-sh/pithy/issues/146) stays, as what it is — the failure a rename over a link produces, which is why the choice is follow or refuse and never replace. A citation of a fixed defect does not rot the way a citation of a live arrangement does. `resolveWritePath`'s `apps/` reference ([#147](https://github.com/pithy-sh/pithy/issues/147)) is the same kind, and stays for the same reason.
  
  The same two citations had five producers, not one, so all five are fixed rather than the first. `atomic.test.ts` argued the containment rule from `scripts/worktree.ts` in three comments; `project/devVars.ts` described writing "through the shared file's symlink". Fixing one and filing the rest is the enumerating habit that gave this class six producers already.
  
  **Two of the five were not stale prose but instructions that fail when followed.** `packages/cloudflare/README.md` and `packages/storage/README.md` told a reader to run `bun run vars:local` before the live suites. That task was deleted with everything else in [#154](https://github.com/pithy-sh/pithy/issues/154) — it is in no `package.json` and in no `turbo.jsonc`, so the documented first step exits non-zero. Both now say what actually supplies credentials: `packages/cloudflare/.dev.vars`, a real file nothing creates, with `process.env` overlaid per key for whatever it does not set. Neither `pithy dev` nor `pithy seed` fills that gap — `apps/` is the registry, so generation reaches an adopter's Workers and never a kit package.
  
  The storage README carried a second error the first one hid, and it named the wrong package. Its live suites take credentials from `loadIntegrationCreds` in `@pithy-sh/cloudflare`, and that reads the `.dev.vars` beside *itself* — so a file in `packages/storage/` is read by nothing, whatever put it there. Anyone who followed the old step and wrote one got no error saying so, just a suite that skipped for want of credentials it was standing next to. The section now names `packages/cloudflare/.dev.vars`, and the harness says the same thing at the line that computes the path.
  
  No behavior change. The ownership rule, its two accepted limits, and every test assertion are untouched; `docs/ACCEPTED-LIMITS.md` remains where the limits are argued.

- [#237](https://github.com/pithy-sh/pithy/pull/237) [`96e5f51`](https://github.com/pithy-sh/pithy/commit/96e5f5120fd496665bb1019d8465183ae9e02e5a) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy feature sync --json` reports one `data` field where it reported `migrated` and `seeded`.
  
  Both came from one boolean — the `--skip-data` flag — so they could never disagree. Every consumer's `if (migrated && !seeded)` was a branch that could never fire and could never be tested, and if the two steps were ever split that dead branch would silently become live with whatever meaning the split invented. One flag, one field.
  
  `migrated` was also already taken. On `pithy upgrade` it means the narrower "the migration step ran", so `feature sync` spending it on "migrated *and* seeded" was itself a shared key with two meanings — the defect [#231](https://github.com/pithy-sh/pithy/issues/231) is about. It is no longer shared: the CLI's `--json` vocabulary gate records it against `upgrade` alone.
  
  Two facts that can differ was not on offer either. Both steps throw on failure, so any run that reaches the payload ran both or neither.
  
  `feature.create` and `feature.provision` **drop the pair rather than emit a constant.** Neither has a flag that can skip the steps and both steps throw, so a report existing at all was already the proof they ran; `migrated: true, seeded: true` was a constant with the grammar of a fact. If either ever grows a `--skip-data` of its own, `sync`'s `data` is the field to copy — a value that can be `false` is the only kind worth emitting.
  
  `docs/commands/feature.md`'s three `--json` tables say so, held to the code by the gate that fails a payload changed without its page.

- [#213](https://github.com/pithy-sh/pithy/pull/213) [`0ff0cd5`](https://github.com/pithy-sh/pithy/commit/0ff0cd54cb926a015b3bac7383976a36729788d4) Thanks [@kingmesal](https://github.com/kingmesal)! - The ENOENT gate's two known gaps are closed, and its remaining limit is a number rather than a sentence ([#204](https://github.com/pithy-sh/pithy/issues/204)).
  
  **A read the scan could not see.** `project/envInventory.ts` spelled out an `ENOENT` branch for a read it
  performs through `readWranglerConfig`. The branch was correct — it rethrew — and invisible to the gate,
  which recognizes the leaf calls that hand bytes back and knows nothing about who wraps them.
  `readWranglerConfig` reads through `readOptionalFile` now, which puts the wrapper inside the rule instead
  of outside it, and `envInventory` asks for the answer rather than deriving it from an errno. Nineteen
  modules read a `wrangler.jsonc` through that wrapper; all nineteen get a `PithyError` naming the file
  where they used to get node's raw error, and `readOptionalWranglerConfig` is the one that answers `null`
  for an absent file so `pithy env` can carry on with the other Workers.
  
  **The general question, answered.** Seventy-four exported functions across sixty modules perform a content
  read and forty modules call one, so a read behind a wrapper is the ordinary case here. But the population
  that takes either rule's shape is nine call sites, eight of them `wrangler.jsonc` reads, seven of those on
  read-only `doctor` and `deploy` surfaces the discard rule is scoped away from on purpose. Two remain —
  both in `capabilities/reconcile.ts`, already declared for its own `readFile`. Teaching the gate to resolve
  wrappers means a whole-tree symbol pass living inside a test to find one site that was already correct and
  one module already on the list. It is not worth it, that is written down in the gate rather than left to
  be rediscovered, and the count is what will say when the answer changes.
  
  **The last path from "the read succeeded" to "empty base".** `readManifestDocument` returned `{}` when
  `pithy.worker.jsonc` parsed to something that was not an object, and the next write rebuilt the file from
  it. `null` walked straight through the `typeof value === "object"` check written to stop it, an array
  passed and then lost every key `stringify` drops off one, and comment-json boxes a top-level scalar so a
  file holding `"react"` was an `"object"` too. Absent is `{}`; present-but-not-a-document is a refusal
  naming the file and the shape found in it, never a byte of what it holds.

- [#54](https://github.com/pithy-sh/pithy/pull/54) [`1c01950`](https://github.com/pithy-sh/pithy/commit/1c01950be691b196fde6c8265eba42f88dbf7635) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy` now writes `wrangler.jsonc` and `.dev.vars` atomically and through one shared helper, so a crash mid-write can't corrupt them and config formatting stays consistent across commands.

- [#220](https://github.com/pithy-sh/pithy/pull/220) [`b37e6c2`](https://github.com/pithy-sh/pithy/commit/b37e6c2ed52a8d1c506393977b06de6027fade36) Thanks [@kingmesal](https://github.com/kingmesal)! - A config that will not load names its own cause, instead of guessing one.
  
  A `pithy.config.ts` that would not import produced one sentence whatever went wrong: `Could not load <path>.` plus *"Install the project's dependencies (e.g. bun install), then check the config for errors."* A missing dependency and a stray brace were byte-identical. The real reason — the `SyntaxError`, or the specifier that did not resolve — was captured into `detail`, and the CLI renderer never prints `detail`.
  
  That is worse than silence, because the advice is followed. `bun install` cannot fix a stray brace. The adopter runs it, nothing changes, and the parser's own message was discarded one frame up. [#172](https://github.com/pithy-sh/pithy/issues/172) was this same defect wearing a different hat: a config that would not load naming the wrong cause, misdiagnosed twice before anyone traced the import edge. It was fixed as a bug in one barrel; it was also a bug in how a config-load failure is reported, and only the first half was fixed.
  
  The failure is now classified, and the `action` chosen from it rather than asserted over it. An unresolved import names the specifier and says to install, which is where `bun install` was always right. A parse error gives the parser's own reason and its position, and says installing will not help. A config that throws while loading says what it threw. A cause that matches none of them gets **no** remedy at all — a wrong action is worse than no action.
  
  The security boundary is unchanged and now tested. `message` stays exactly `Could not load <path>.`, and nothing from the throw site reaches `action` either: the cause's message is used only when the whole of it is one short line with no absolute path and no stack frame, which is what separates `Expected identifier but found "{"` from the multi-line ANSI box that quotes the file and its source. Everything dropped is still in `detail`, where the renderer cannot print it and the HTTP codec strips it.
  
  `classifyConfigLoadFailure` is exported and tested directly, because `bin` runs on Bun and the suite runs on Node. Bun's `ResolveMessage` and `BuildMessage` are not `instanceof Error` — an earlier draft gated on that, passed its whole suite against `Error`-based fixtures, and silently dropped the parser's sentence on the only runtime that ships.

- [#237](https://github.com/pithy-sh/pithy/pull/237) [`96e5f51`](https://github.com/pithy-sh/pithy/commit/96e5f5120fd496665bb1019d8465183ae9e02e5a) Thanks [@kingmesal](https://github.com/kingmesal)! - A `--json` key means one thing across the CLI, every payload names the command that wrote it, and a gate keeps it that way.
  
  `pithy upgrade --json` dropped `deployedAs` on a real run. `ReconcilePlan` carried it, `ReconcileApplied` did not, and both come back in the same `workers` array with `dryRun` saying which — so a consumer that read the deployed script name worked under `--dry-run` and read `undefined` on the run that actually wrote something. The applied entry carries it now.
  
  `pithy alias --json` lost its `action` key on the unknown-shell path — the one path where nothing was written to any file, and so the one a caller most needs to classify. Every alias payload leads with `command` and `action` now; `alias` was also the only command in the CLI whose payload never named itself.
  
  The durable part is the gate. Every documented payload names its `command`, and every top-level key more than one command emits is enrolled in a shared vocabulary asserted equal to the pages in both directions. A scan cannot read meaning, and the wording of two pages that agree is free to differ, so the gate does not pretend to compare sentences — it makes a shared name impossible to introduce silently. A key a second command starts using fails until someone writes it down beside the command that already had it, which is the comparison that was never being made. Proven by planting a collision, rather than asserted.
  
  `pithy doctor --json` is the one payload still not naming its command, listed and asserted rather than excused, so closing it fails the gate until the list shrinks with it.

- [`5d69fb5`](https://github.com/pithy-sh/pithy/commit/5d69fb57c06d6a8d28a2bce43ccc3cf6e0c04097) Thanks [@kingmesal](https://github.com/kingmesal)! - New package: `@pithy-sh/leaderboard` — rank your players on your own Cloudflare account. Submit a score, read the standings, read your own rank, daily through all-time. One store, always: D1. There is no engine flag, because a Durable Object bills rows exactly as D1 does, adds request and duration billing D1 lacks, and is single-threaded with the same 10 GB cap — so it fixes neither cost nor hot-board serialization. Scale is a cadence dial, and the dial is pure D1. A board definition is the unit of config: `direction` (immutable), `aggregation` (`best` | `latest` | `sum`), and an optional CRON `window`. Retention defaults to keep-all — storage is never the cost driver, so nothing is deleted unless a board sets `retain` (keep the newest N closed windows, a product limit) or `retainDays` (delete data older than N days, a compliance limit); the two are mutually exclusive per board. CRON rather than a fixed enum is what makes calendar months and years expressible — Apple caps recurrence at 30 fixed days and Google ships no monthly at all. Entries are keyed `(board, window, player)`, so each window carries its own aggregation state. Ties break by earliest `achievedAt` then `userId`, making the ordering total — so dense-vs-competition ranking never arises and neither is implemented. `rank: "live"` is the default: correct, no moving parts, and $0 under ~10k players; `rank: { materialize: <cron> }` stores the rank and refreshes it in keyset-walked chunks bounded by D1's 100-bound-parameter cap and 30-second query limit, which is the documented path past ~100k players. The refresh runs as a cron-triggered Cloudflare Workflow that checkpoints the keyset cursor per batch — a board of any size ranks across as many durable steps as it needs and resumes from the last checkpoint on a crash, so there is no per-run entry ceiling. It needs a cron trigger but not a dedicated worker; it can be folded into the app worker, and stays inside Cloudflare's free Workflow allowances at any realistic cadence (all state is D1, awaiting steps burn no CPU). A D1 advisory lock (`pithy_leaderboard_locks`) serializes refreshes: if a cron fires again while one is still running, the second instance cannot take the lock and skips, so two passes never interleave their chunked writes into an incoherent rank set; a crashed instance's lock ages out and is reclaimed by the next fire. Ranking uses no window functions — `RANK() OVER` is undocumented on D1, and a Miniflare pass is not evidence about production — and a query-plan test reads D1's own `EXPLAIN QUERY PLAN` to prove the ranking index is chosen. Writes are server-authoritative by default, inverting the vendor norm: a submission needs the board's submit scope and carries a score and nothing else, with the player from the AuthContext seam and the timestamp from the server. Per-board `min`/`max` bounds, player-controlled visibility, and a moderator hide/remove API are the anti-cheat baseline; friends/segment views and tiers are dimensions over the same store, not second boards. Read-your-own-writes rides the D1 Sessions API on an `x-pithy-d1-bookmark` header, so replication lag never hides a player's own submission. Editing a board's immutable fields after entries exist fails with `leaderboard/board_immutable` rather than silently reinterpreting stored scores. Each board carries an immutable `store` discriminant (`"d1"` today, enforced by the same drift guard as direction/aggregation/window) so a future column-oriented, approximate board type can be added per board without disturbing exact D1 ranking. A per-board `trackActivity` flag (default off) guards non-improving `best` submissions to zero rows written — the capability's largest cost lever, since submission writes dominate the bill; setting it true keeps `submittedAt` a true last-seen timestamp at full write cost. The entries table uses a plain `INTEGER PRIMARY KEY` rather than `AUTOINCREMENT`, measured to save a `sqlite_sequence` write on every upsert and keep guarded no-ops truly free. Both submission writes and the materialize refresh write are priced from D1's own `meta.rows_written` (a submission writes 2, a rank-only refresh 1), and the board drift guard re-reads the winning record on the first-submission path so a divergent definition cannot slip through a concurrent insert. Every route declares a verification strategy and is auth-gated; runtime throws `leaderboard/*` errors. Ships a reproducible, test-pinned cost model (`bun run --filter @pithy-sh/leaderboard costs`) whose write figures are measured against D1's own `meta.rows_written`, `docs/costs.md`, and the vendor comparison at pithy.sh/docs/capabilities/leaderboard/differentiation — an honest cross-vendor price comparison (the free platform SDKs and PlayFab are cheaper; the trade is cross-platform reach and adopter-owned data). Licensed MIT.
  
  `@pithy-sh/core` gains the six `leaderboard/*` members of the `ErrorPayload` union. `@pithy-sh/cli` corrects the leaderboard catalog rationale.

- [`d60788a`](https://github.com/pithy-sh/pithy/commit/d60788ac98e4317368156bdac438cebd621788a2) Thanks [@kingmesal](https://github.com/kingmesal)! - New package: `@pithy-sh/ledger` — a per-user balance ledger for whatever an app's economy runs on (chips, gold, gems, credits), currency-agnostic, in your own D1. Correctness is enforced by the database, not by hopeful application code: every movement is a single `DB.batch` (atomic — the ledger entry and the balance change commit together or not at all), idempotent on a caller-supplied `ref` written as a `UNIQUE` row (a payout delivered twice pays once), and overdraft-safe by a `CHECK (balance >= 0 AND held >= 0 AND held <= balance)` on the account (a debit or hold past solvency aborts its transaction, even against a balance a concurrent operation just lowered — no race slips past SQLite). Statements are built with Kysely (so `CamelCasePlugin` owns the columns and reads go through the codecs) and compiled into the batch. Operations are credit, debit, atomic transfer, and the wagering primitives — hold (reserve a stake), release (return it), capture (spend it) — which is what makes betting safe, so it pairs with `@pithy-sh/multiplayer`. Amounts are integers in the currency's minor unit, never floats. It takes no position on whether the units map to money, or the regulation that implies — that is the adopter's. A thin HTTP surface lets players read their own balance and history; moving another player's funds is server-authoritative and needs the `ledger:admin` scope. `core` gains the `ledger/*` error codes; the CLI adds it to the capability catalog. Licensed MIT.

- [#188](https://github.com/pithy-sh/pithy/pull/188) [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6) Thanks [@kingmesal](https://github.com/kingmesal)! - The rest of the line a manifest writes into a generated config.
  
  [#171](https://github.com/pithy-sh/pithy/issues/171) narrowed what a manifest may state as an option's **value**, so the renderer could only be handed shapes it prints the way Biome would. It left the option's `key` and its `describe` as `z.string().min(1)`, and both are interpolated raw into the TypeScript `pithy add` and `pithy upgrade` write. `renderConfigValue` guarded the keys of a *nested* object and threw; the line's own key had no guard at all.
  
  The schema parsed every one of these and the renderer emitted every one of them: `content-type` became `content-type: "x",`, which is not TypeScript — Biome answers with three parse errors. So did `a"b`, `1`, `a b`, and `}) ; evil(`. A `describe` carrying a newline put its second line into `pithy.config.ts` as bare code; one with trailing whitespace failed `biome format`.
  
  This is not only a formatting bug. A manifest is read from `node_modules/@pithy-sh/<cap>/pithy.manifest.json` — third-party data — and an option key is that data interpolated unescaped into generated source. `}) ; evil(` is the shape that makes the point. Nothing shipped today carries such a key: all 15 manifests and their 40 options are bare, so this was latent, and it predates [#171](https://github.com/pithy-sh/pithy/issues/171).
  
  `ConfigOption.key` is now a bare identifier and `ConfigOption.describe` is one line with no trailing whitespace — [#171](https://github.com/pithy-sh/pithy/issues/171)'s own argument applied to the rest of the line. The refusal names the manifest and the option: `@pithy-sh/audit ships a malformed pithy.manifest.json: configOptions[1].key — A config option key must be a bare identifier, and "content-type" is not`. `renderConfigOptionLine` refuses the same keys, because `--set` reaches it without passing through a manifest.
  
  The comment above the line had two producers, which is how the line below it came to have two in the first place. `renderConfigOptionComment` is now that one function, and `pithy add` and `pithy upgrade` both call it. `MissingConfigKey` stops copying the manifest's contract for `key` and `describe` and refers to it, as its `default` already did.
  
  Every boundary here was measured by running Biome, not guessed. A line terminator ends a `//` comment and trailing whitespace fails the formatter; leading whitespace, an interior tab, non-ASCII, `${x}` and a comment of any length do not. A test renders both lines for every option in every manifest the repo ships into a real scaffold and runs that scaffold's own `biome check` over the result, with a control that proves the gate bites.

- [#191](https://github.com/pithy-sh/pithy/pull/191) [`16163db`](https://github.com/pithy-sh/pithy/commit/16163dbc7ef1e4a2f01410edc94253f406fcd503) Thanks [@kingmesal](https://github.com/kingmesal)! - A capability that is installed and broken no longer disappears without a word.
  
  `availableManifests` caught every failure from loading a manifest and skipped the package. The catch is there to skip packages that ship no manifest, which is ordinary — `@pithy-sh/cli` is not a capability. It also swallowed a manifest that **is** there and is **invalid**, so a schema refusal made the capability vanish from `pithy add --list`, `pithy upgrade` and `pithy doctor` with nothing said anywhere. The three commands an adopter runs *because* something is missing were the three that stayed silent.
  
  Missing and invalid are different answers and this code gave them the same one. Only `ENOENT` is a silent skip now. A parse failure, a schema refusal, or a file that will not open is reported, naming the package and the reason — and the reason is the schema's own refusal text, so it reads the same as `loadManifest`'s on the direct path.
  
  Each caller reports it the way it reports: `pithy add --list` names the package on stderr and still prints the other fifteen entries, because one broken package must not cost the listing; `pithy upgrade` prints a warning above the Workers, since manifests install once at the project root and belong to no Worker; `pithy doctor` carries a `manifests` check in `Project health` that fails the exit, so CI gates on it. `--json` carries `manifestFaults` on both commands.
  
  `loadManifest` had the same shape on its own path: every read failure became "No capability named X is installed", which for an unreadable file sends the adopter to `pithy add` — the command that has just declined to run. It now tells the two apart.
  
  Third instance of this defect. `readDevVarsSource` read every errno on `.dev.vars` as absence, and `readDevJson` did the same for `dev.json`; both now say only `ENOENT` means gone. Tests cover missing, unparseable, schema-invalid and unreadable separately, because they were one case in the code.

- [#191](https://github.com/pithy-sh/pithy/pull/191) [`16163db`](https://github.com/pithy-sh/pithy/commit/16163dbc7ef1e4a2f01410edc94253f406fcd503) Thanks [@kingmesal](https://github.com/kingmesal)! - A capability's own name and package, and the rule that stops the fourth one.
  
  [#171](https://github.com/pithy-sh/pithy/issues/171) narrowed a manifest option's **value**. [#174](https://github.com/pithy-sh/pithy/issues/174) narrowed its **key** and its **describe**. Neither touched the capability's own `name`, which reaches generated TypeScript twice — the import binding and the registration call — or its `package`, which reaches the import specifier. Both were still `z.string().min(1)`.
  
  Reproduced with the real CLI. A manifest declaring `"name": "audit }) ; evil("` was accepted, and `pithy add audit` wrote
  
  ```ts
  import { audit }) ; evil( } from "@pithy-sh/audit/src/index";
      audit }) ; evil((),
  ```
  
  then reported `Done.` A `"package": "@pithy-sh/audit/src/index\"; evil(); //"` closed the quoted specifier and appended a statement, and reported `Done.` too. A manifest is third-party data read from `node_modules`; this is that data interpolated unescaped into a file the adopter's own `bun run lint`, `tsc` and runtime all read.
  
  `CapabilityManifest.name` is now a bare identifier and `package` an npm package name. `peerCapabilities` and `optionalCapabilities` are held to the same rule as `name`, because that is what they are. The refusal names the manifest and the field, as [#174](https://github.com/pithy-sh/pithy/issues/174)'s does: `@pithy-sh/audit ships a malformed pithy.manifest.json: name — A capability name must be a bare identifier, and "audit }) ; evil(" is not`.
  
  The two lines have producers now, as the option's two lines got in [#174](https://github.com/pithy-sh/pithy/issues/174): `renderCapabilityImport` and `renderCapabilityRegistration` in `@pithy-sh/core`, total over what the schema parses. `pithy add` writes both through them; `pithy upgrade` writes the registration head through the second when it converts a one-liner into a block, which was the third place the name was interpolated by hand.
  
  **The part that matters is the gate.** Three rounds, three fields, one rule that kept living at the call site that had just been fixed — so the rule is stated at the schema and enforced by a test that walks it: every string a manifest may state carries a pattern or a refinement, or it is named in `NEVER_RENDERED` with the reason no generated file can carry it. A string field added to `CapabilityManifest` with neither fails the build on the commit that adds it, whatever it is called. Deny by default, because enumerating the fields known at the time is exactly what produced the first two misses. A second test renders the **whole** config `pithy add` would write for every capability the repo ships — imports, registrations, option lines — and puts it through a real scaffold's own `biome check`, with a control that proves the gate bites.
  
  Every consumer of `name` was checked under the narrowed type. The catalog now has a test that every built-in entry states a name and a package the manifest schema would accept, since a mismatch there would read as "not installed" forever. `pithy add --eject` builds its fork directory from the name, so the names that could escape `./capabilities/` are exactly the names the schema now refuses. `remove`'s test fixtures go through `parse` rather than a cast.

- [#237](https://github.com/pithy-sh/pithy/pull/237) [`96e5f51`](https://github.com/pithy-sh/pithy/commit/96e5f5120fd496665bb1019d8465183ae9e02e5a) Thanks [@kingmesal](https://github.com/kingmesal)! - The last reader that cast now checks, and a write that writes nothing stops refusing ([#222](https://github.com/pithy-sh/pithy/issues/222)).
  
  **`readManifestDocument` validates instead of asserting.** `ui/workerUi.ts` was [#204](https://github.com/pithy-sh/pithy/issues/204)'s original instance and the one reader in this family that could take the merge-base read and did not. It refused on a parse failure and then *cast* to `ManifestDocument` — a type claiming `dev` and `ui` are objects — so a `pithy.worker.jsonc` whose `ui` is the string `"react"` reached the merge as if valid and `stringify` renamed the result over the adopter's file. A cast is the assertion no test can fail. It takes the read now, and the cast is a schema.
  
  Two things came with that. `readMergeBase` grew one seam — **which parser turns the bytes into a value** — because `JSON.parse` cannot read a manifest with a comment in it, and that is a property of the file rather than a decision about what a failure means. The four refusals and the dropped parser error are unchanged by it. And the manifest's schema validates *without rebuilding*: comment-json hangs the file's notes off the object as symbol-keyed properties, and every Zod object schema constructs a new object from the keys it validated, so parsing rather than checking would have traded the cast for a quieter version of the same loss — every comment in the manifest gone at the next write.
  
  **No refusal quotes a line of any of these files.** `detail` may name a path, an errno, a shape or the key path that failed; neither `message` nor `detail` carries a byte of what was in the file. This reader used to put comment-json's own message straight into `detail`, and comment-json quotes the line it choked on exactly as `JSON.parse` does.
  
  **A write that writes nothing now reads like the report it is.** `writeBootstrapVars(dir, {})` and `removeBootstrapVars(dir, [])` read a merge base and could refuse although they wrote nothing — reached by `writeDevVars({ values: {} })` in the turnstile teardown, where it turns a regeneration into a failure over a file the run was never going to touch. The split in that module is by *power*, not by file, so the early return moves ahead of the read and the set it answers is `readBootstrapVars`'s. `removeBootstrapVars` keeps its strict read for every non-empty `names`, and that is the same rule rather than an exception to it: the early return belongs before the read exactly when the caller's own arguments settle whether anything is written, and "that name is not in the file" is a claim about contents that a file nothing could read does not support.

- [#225](https://github.com/pithy-sh/pithy/pull/225) [`128f0d3`](https://github.com/pithy-sh/pithy/commit/128f0d32907cbcc3856c38dc4b2d590e1423b156) Thanks [@kingmesal](https://github.com/kingmesal)! - A merge base is now known-good, not merely non-throwing.
  
  [#209](https://github.com/pithy-sh/pithy/issues/209) closed one of the three ways a credential file could be read as `{}` and written over: a `tokens.json` or `dev.json` that parsed to something which is not a record. Two were left, and the likelier of them was left wide. **A file that will not parse** — `{ not json`, a stray brace after someone opened the file to look at what was in it — read as an empty document, and the next `writeMintedToken` renamed one environment's token over three. **A record that fails its schema** — `{"dev":{"CF_TOKEN":12345}}`, `{"vars":{"K":7}}` — did the same. `tokens.json` is keyed by environment and `dev.json` has other tenants, so what a write replaced was other people's live Cloudflare credentials and a developer's dev-login preference, with the run reporting a clean write.
  
  Both were pinned by reader assertions, deliberately. `readBootstrapVars` argues the case at length — *"every failure is an empty set, and that is deliberate here where it is a defect elsewhere"* — because nothing is rewritten from that call and a hand-edited preferences file must not stop `pithy dev`. **That argument is sound, and it is about that call rather than about the file.** It was being read as if it belonged to the file, which is how the reader and the writer came to be the same function.
  
  So this is a split rather than a tightening. `readMergeBase`, beside `readOptionalFile` and `requireRecord` in the module that already owns *what did this read mean*, refuses in every state but one: unopenable, not JSON, parsed-but-not-a-record, and parsed-but-not-this-document are four refusals, each in the calling file's own words and error class. **Absent is the only state that licenses starting from empty**, and what "empty" is belongs to the schema. The lenient reads keep answering `{}` exactly where they did: `readMintedTokens` for a reporting read that rewrites nothing, `readBootstrapVars` for the generation `pithy dev` starts through.
  
  **The lenient read cannot be reached by a writer, and that is a type rather than a sentence.** All five instances of this defect happened the same way — a call site picked the lenient one of two and nothing said so until a file had been replaced — so a rule in a docstring is precisely what they all had. `readMergeBase` hands back a `MergeBase`: the document and the file it came from, which only that function mints. Every merge takes one, and every write goes back to `base.path` rather than to a path derived a second time. A writer handed a reader's `{}` is a compile error at the merge instead of a replaced credential file at the rename, and the gate for that is in `readOptionalFile.test.ts`.
  
  The parser's own error is dropped rather than carried, which is the one place in that module a cause is deliberately lost. `JSON.parse` puts the offending text in its message — `Unexpected token 'n', "{ not json" is not valid JSON` — and every file this was written for is credentials. A refusal names the path, and where a schema broke it names the key path and never the value on it.

- [`532e438`](https://github.com/pithy-sh/pithy/commit/532e4381fe863d723734cb16841411d5d7541c52) Thanks [@kingmesal](https://github.com/kingmesal)! - New package: `@pithy-sh/multiplayer` — authoritative, turn-based multiplayer sessions on your own Cloudflare account, and Pithy's first Durable Object. The one thing a relay cannot do: the server holds game state no client can be trusted with, resolves it, and writes a durable result to your D1. A session is game-agnostic — membership bound to an authenticated user (never client-asserted), a lifecycle, hidden per-player state, an alarm-driven deadline (never a timer, so the object hibernates between turns), the WebSocket Hibernation API, and a one-way publish of results to `@pithy-sh/leaderboard`. What a game *is* lives behind a `GameModel` seam resolved from a registry by `kind`. On top of it, three reusable pattern helpers own the lifecycle plumbing — `simultaneous` (collect one hidden submission per player, resolve together), `turnBased` (turn order and advancement), and `wageringTable` (a persistent casino table's bet book, holds, and settlement) — and three example games ship layered on them: `battle` (secret simultaneous moves; an offense scores unless any opponent blocked it, a duel or an N-player free-for-all), `connect-n` (tic-tac-toe, Connect Four, gomoku in one config), and `craps` (pass/don't-pass/field, come-out and point phases, shooter rotation). Adopters register their own game the same way. It also provides a wagering stack: provably-fair randomness (a per-session crypto seed committed by SHA-256 up front and revealed at the end, feeding a deterministic dice/shuffle stream the DO advances and persists — an auditor can replay every roll); a persistent `table` mode where players buy in and cash out between rounds; and a wager seam where a pure model *declares* ledger effects (hold a stake, capture a loss, credit a win) that the DO settles through `@pithy-sh/ledger` before the state commits, so a stake a player cannot cover rejects the action and a deterministic model's stable refs make a replay pay once. It is not rooms, chat, presence, or real-time action netcode — Cloudflare's PartyServer ships those. `core` gains a `durable_object` binding type and the `multiplayer/*` error codes; the CLI wires the DO namespace binding and its `new_sqlite_classes` class-migration tag into `wrangler.jsonc` for every environment on `pithy add multiplayer`, and reverses both on remove. Licensed MIT.

- [#188](https://github.com/pithy-sh/pithy/pull/188) [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6) Thanks [@kingmesal](https://github.com/kingmesal)! - Multiplayer's config loads outside workerd, and every capability's entry point is held to it.
  
  `@pithy-sh/multiplayer/src/index` re-exported the `MultiplayerSession` Durable Object, and the routes imported two constants out of that same module — so the entry point an adopter's `pithy.config.ts` imports dragged `cloudflare:workers` in and threw everywhere but workerd. `pithy upgrade --dry-run` on any project composing multiplayer died with "Could not load pithy.config.ts", naming the wrong cause ([#172](https://github.com/pithy-sh/pithy/issues/172)).
  
  The factory and the Durable Object are two things with two runtimes, and they are now two entry points. `multiplayer()` and its config come from `@pithy-sh/multiplayer/src/index`; the class comes from `@pithy-sh/multiplayer/src/session/durableObject`, which is where the manifest's scaffold step already told adopters to export it from. The header and RPC sentinel both sides share moved to a pure `session/protocol` module. A worker that re-exported the class from `src/index` re-points that one line at the deep path.
  
  The invariant is a gate, not a fixed bug: `configEntrypoints.test.ts` imports every cataloged capability's entry point in its own Node process and requires it to resolve. It names no forbidden module — it performs the import — so the next entry point that reaches for a runtime-only one fails in CI rather than in an adopter's CLI.

- [#237](https://github.com/pithy-sh/pithy/pull/237) [`96e5f51`](https://github.com/pithy-sh/pithy/commit/96e5f5120fd496665bb1019d8465183ae9e02e5a) Thanks [@kingmesal](https://github.com/kingmesal)! - No credential-resolving parameter in the CLI is optional any more. `OPTIONAL_ACCOUNT_OWED` is empty.
  
  [#226](https://github.com/pithy-sh/pithy/issues/226) made `buildEnvInventory`'s `account` required and left a written inventory of the rest: five more declarations that could be omitted, each with what making it required would cost. This is that inventory, emptied.
  
  `MigrationFanOutOptions`, `DropCapabilityOptions`, `SeedDriverOptions` and `AddBootstrapOptions` take a required account now, and so does `probeAccountEvidence` — which was the worst of the five and the least visible. It took the account as a **default parameter**, `= null`, so the `null` was written at the declaration and every call site said nothing at all. The verdict that path can reach is `orphaned`: *"this live database is not yours."* A project naming `cloudflare.accountName` had its resources looked for in the default account, found none, and fed that absence to a deduction whose worst answer is a confident sentence about somebody else's production database. Wrong credentials that refuse are a bad afternoon; wrong credentials that answer are what this parameter now makes unwritable.
  
  Two seams carried no account at all, so plumbing came before threading. `SeedProjectOptions` has one, so `seedProject` can hand it to the driver that opens a real D1 and a real R2. `dashboard/registry.ts`'s `OpenDriver` has one, so `openConnectionRegistry` can name an account — a `--env staging` lookup opens the app database over REST, and it was opening it against whichever file the machine defaulted to.
  
  Everything downstream follows: `pithy add`, `pithy remove --drop`, `pithy seed`, `pithy dashboard`, `pithy upgrade --migrate`, `pithy doctor`'s health and project-name checks, and all three `pithy feature` paths resolve the account their own project names. `feature create`, `provision` and `sync` read it from the **worktree's** root config, beside the project name they already read there, because the branch is what decides both.
  
  Verified with two accounts on one machine — `cloudflare.alpha.json`, `cloudflare.beta.json`, an unnamed `cloudflare.json`, and a hostile `CLOUDFLARE_ACCOUNT_ID` exported throughout. Each project's commands reach its own account and no other; a project naming none gets the unnamed file; and a pinned `cloudflare.accountId` the credentials contradict refuses with no network call made.
  
  **`pithy doctor` refuses that mismatch without exiting.** `cloudflareEnv` throws on it, which is right for a command resolving its own credentials — but a diagnostic that dies on the fault it exists to report tells nobody anything. So the probe keeps the refusal and drops the throw: no account is asked, nothing is established, and the verdict stays on the local deduction and out of reach of `orphaned`. The mismatch is already a line of the same report, and one fact belongs in one line.
  
  `cloudflare/accountArgument.test.ts` gains the other half of its gate. The walk can only fail an account that is *optional*; a declaration deleted or moved leaves it nothing to find, which is the quietest possible revert. Every module that reached required is now pinned by name, asserted in both directions.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - A malformed the dev secrets file no longer prints its own contents.
  
  `comment-json` embeds the entire source in its `SyntaxError.message`. The write path re-parsed with a
  bare `parse` and no catch, so one missing brace put every value in the file on the terminal. Every parse
  in the module now raises the loader's sanitized error — a path, a line, a column, and nothing else.

- [#220](https://github.com/pithy-sh/pithy/pull/220) [`b37e6c2`](https://github.com/pithy-sh/pithy/commit/b37e6c2ed52a8d1c506393977b06de6027fade36) Thanks [@kingmesal](https://github.com/kingmesal)! - A credential file that parsed to something other than a document is refused, not used as an empty base.
  
  `readMintedTokens` answered `{}` for a `tokens.json` that parsed to `null`, a string, a number, a boolean or an array, and `writeMintedToken` used that same reader as its merge base. `readDevJson` did the same for `dev.json`, and `writeBootstrapVars` and `removeBootstrapVars` wrote over it. In both cases one malformed top-level value turned the next write into a replacement: `tokens.json` is keyed by environment, so every *other* environment's minted Cloudflare credential went with it, and `dev.json` has other tenants — the dev-login preference beside the bootstrap set. The run reported a clean write.
  
  Neither existing defense could see it. `readOptionalFile` ([#190](https://github.com/pithy-sh/pithy/issues/190)) distinguishes absent from unreadable, which closes "the file would not open"; this read succeeded. The `ENOENT` gate names no errno here and discards no failure, so it sees nothing either. The loss happens one step later, when a writer treats an unexpected shape as an empty one.
  
  Absent is still `{}`, and so is a file that will not **parse** — nothing can be made of it either way, and a half-typed `dev.json` must not stop `pithy dev`. A value that *parsed* is a claim about what is in the file, and it is now a refusal naming the path and the shape, with nothing written.
  
  The check lives in `readOptionalFile.ts` rather than at the third, fourth and fifth call site. Three readers made this assumption independently — `pithy.worker.jsonc` ([#204](https://github.com/pithy-sh/pithy/issues/204)) and these two — which is this repository's count for a rule belonging at the thing being called. [#204](https://github.com/pithy-sh/pithy/issues/204)'s own copy of the tag check is routed through it rather than left beside it, so there is one implementation and not two; each reader keeps its own sentence, exactly as each already keeps its own refusal for a file that would not open. It asks the value's own tag rather than `typeof`, because `typeof null === "object"` and **comment-json boxes a top-level scalar** so it has somewhere to hang the file's comments: `parse('"react"')` is a `String` object, not `null`, and `typeof` calls it an `"object"` too. A `null` check reads as the whole rule and is a quarter of it.
  
  The two docstrings that claimed the writer was the one that refused now say what is true: for a non-record it never was.

- [#225](https://github.com/pithy-sh/pithy/pull/225) [`128f0d3`](https://github.com/pithy-sh/pithy/commit/128f0d32907cbcc3856c38dc4b2d590e1423b156) Thanks [@kingmesal](https://github.com/kingmesal)! - The script that decides which gates run is reviewable, and so is every other file in the tree.
  
  `.github/scripts/crossPackageReads.ts` held a literal NUL byte at its dedup separator, from the day it
  was written. A NUL is what makes git call a file binary, so `git diff` printed `Bin 10043 -> 10128
  bytes`, `--numstat` printed `-`, and **not one line of that file has ever been reviewable as a diff.**
  It is the script that derives the cross-package read map [#173](https://github.com/pithy-sh/pithy/issues/173) built so a gate runs on the pull requests
  it gates — the file whose job is to make gates run was the one file whose changes nobody could read. It
  is also the likeliest reason two comments in it spent three commits asserting something false: the
  reviewer who would have caught the contradiction was never shown it ([#211](https://github.com/pithy-sh/pithy/issues/211)).
  
  The separator is the two-character escape `\0` now. The runtime key is the same byte, so the derivation
  is unchanged — `--json` is byte-identical against a payload saved before the edit, thirty reads across
  eight targets — and `git diff` renders it as `1 1`.
  
  **It was not the only one, and it was not special to `.github/`.** The gate found two more on its first
  run, both written the same way — a control character typed as a raw byte where its neighbors on the
  same line are escapes:
  
  - `packages/support/src/mime/sanitize.workers.test.ts` feeds `"java\0script:alert(1)"` to `isSafeHref`
    beside `\n`, `\t` and `\r` spelled as escapes.
  - `packages/testers/src/nudge/copy.test.ts` feeds a NUL to the control-character stripper. That file was
    **binary to git**, so the suite that proves hostile control characters never reach a nudge body was
    itself unreadable in review.
  
  **The gate reads the bytes rather than asking git, and that is the point.** git decides binary from the
  first 8000 bytes only. The byte in `crossPackageReads.ts` sat inside that window for three commits and
  sits at offset 8251 today, so git had quietly started rendering the file as text — the defect had not
  gone away, the file had grown past the window. A gate that asks git turns itself off as a file gets
  longer and back on when somebody deletes a paragraph.
  
  The file set is git's index, not the source walk: `.changeset/`, `.husky/` and `.vscode/` all hold
  committed text that the walk skips by design. `git ls-files` does the listing, so the rule that this
  repository writes one walk is untouched. The exception list is empty, and this repository has never
  committed a binary file — no image, no font, no fixture. Adding a line to it costs an argument.
  
  Proven by planting one: a NUL in `planShards.ts` makes `--numstat` report `-` and fails the gate with
  the path and the offset. The byte is built with `String.fromCharCode(0)` throughout the test, because
  writing a test about a NUL is the easiest way to put one in the test file.

- [#237](https://github.com/pithy-sh/pithy/pull/237) [`96e5f51`](https://github.com/pithy-sh/pithy/commit/96e5f5120fd496665bb1019d8465183ae9e02e5a) Thanks [@kingmesal](https://github.com/kingmesal)! - `PITHY_OFFLINE` no longer changes what a unit test says.
  
  [#218](https://github.com/pithy-sh/pithy/issues/218) added the variable so a developer or an agent can stop worrying about reaching a real account, and
  this repository recommends it. Setting it turned a suite red: `PITHY_OFFLINE=1 bunx vitest run
  src/doctor/probeAccountEvidence.test.ts` reported four failures that a plain run does not, and one more
  in `src/commands/add.test.ts`. Under turbo, as CI runs it, nothing sets the variable and everything
  passed. **A guard that silently changes a test outcome teaches people not to use it** — and it had
  already cost a false report, an agent naming those four as pre-existing breakage on `main`, which they
  were not.
  
  **The gate was not at fault, and that was established before anything changed.** `PITHY_OFFLINE` refuses
  the `process.env` credential overlay and nothing else; a resolution handed its own `env` through the
  seam reads that object, so a test supplying credentials through a seam is untouched. Both suites supply
  theirs through the overlay — `vi.stubEnv("CLOUDFLARE_API_TOKEN", "tok")` — because the credentials left
  the checkout in [#182](https://github.com/pithy-sh/pithy/issues/182) and the overlay is the other real supply route. Offline refusing them is offline
  working. Every other suite in the tree was checked the same way and none is affected.
  
  So the fix is where [#198](https://github.com/pithy-sh/pithy/issues/198)'s already was: the unit configs pin it. `NO_ACCOUNT` in `vitest.shared.ts` now
  carries `PITHY_OFFLINE: ""` beside the four blanked credential keys, for the same sentence — **a unit
  result is a fact about the code, not about the shell it ran in.** Blank is not offline, matching how the
  overlay itself reads a blank value. Integration configs state neither: reaching a real account is what
  they are for, and offline is the one thing that legitimately stops them.
  
  The name is spelled in `vitest.shared.ts` rather than imported from the CLI that owns it, and that is a
  cost rather than a preference: vite's config loader externalises bare specifiers, so importing
  `cloudflare/config` reaches `@pithy-sh/core`'s error module externalised and node cannot resolve its
  extensionless relative import — every config in the tree fails to load before a test runs. The copy is
  not gated yet, and the constant says so: the assertion belongs in `ci/testIsolation.test.ts`, which loads
  every config already and can import the real name because a test file is transformed rather than
  externalised.
  
  `probeAccountEvidence` now asserts the offline case rather than depending on its absence: with the pair
  still exported, offline probes no account and claims nothing. `CONTRIBUTING.md` recommends
  `PITHY_CONFIG_DIR` and `PITHY_OFFLINE=1` together, without a caveat.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - The seeder and `pithy add` tell pithy's own injected copy from an adopter's `.dev.vars` line.
  
  Once a secret had been seeded, the transitional copy left in `.dev.vars` read as the pre-[#149](https://github.com/pithy-sh/pithy/issues/149) migration
  case — so deleting the secret from the dev secrets file suppressed it permanently: never minted again,
  never seeded, never reported. An encoded envelope is this tool's writing; a bare string is the adopter's.
  
  Also: a lookup keyed by a secret name is prototype-free at every boundary, and a sentence both halves of
  `pithy add` reach is printed once.

- [#237](https://github.com/pithy-sh/pithy/pull/237) [`96e5f51`](https://github.com/pithy-sh/pithy/commit/96e5f5120fd496665bb1019d8465183ae9e02e5a) Thanks [@kingmesal](https://github.com/kingmesal)! - One filter decides what a runtime's error may say to an adopter ([#228](https://github.com/pithy-sh/pithy/issues/228)).
  
  `safeReason` is the control that stops a parser diagnostic — a multi-line ANSI box quoting an absolute path and the adopter's own source line — from landing in a `PithyError`'s `action`, which the CLI renderer prints and the HTTP codec does not strip. It existed three times, near-verbatim: `project/config.ts`, `capabilities/loadFailure.ts`, and the vite plugin's `workerConfig.ts`, each with its own `ABSOLUTE_PATH`, its own ANSI regex, and its own copy of the tests around them.
  
  A security control in triplicate is one fix away from being a security control in duplicate, and that already happened once. [#223](https://github.com/pithy-sh/pithy/issues/223) found that testing *content* let Bun's build-failure wrapper through — `2 errors building "app/config:12:5.ts"` carries no leading slash, so it passed the absolute-path check and dragged a fabricated `Line 12, column 5` out of the file name with it — and closing it meant editing three files correctly, by someone who knew all three were there.
  
  [#223](https://github.com/pithy-sh/pithy/issues/223) moved `rootCause`, `prop` and `isBuildFailureWrapper` into core as recorded facts about a runtime and deliberately left the rest, on the reading that what a surface may say is that surface's business. That is true of the sentences and false of the filter. Whether a string carries a path, a stack frame or half an ANSI box is a property of the string, and three surfaces cannot hold three answers to it without two of them being wrong.
  
  So the filter moved and the policy did not. `safeReason`, `causeMessage`, `failurePosition` and `unresolvedSpecifier` are `@pithy-sh/core`'s, with the provenance suppression written **once** — a build-failure wrapper is refused before a single content test runs, and `failurePosition` refuses the same shape for the same reason, so no position is ever invented out of a file name again. What each classifier recognizes as unresolved or unparseable, and what it tells an adopter, stays where it was: the capability loader still holds a bad subpath out of its resolution branch, and the three refusals still say their own three sentences.
  
  `@pithy-sh/vite` still depends on `@pithy-sh/core` and on nothing else in the kit. That constraint is what made core the right home for `rootCause`, and it is what makes it the right home for this.
  
  The invariant is a gate rather than a claim: **no module outside core decides whether a cause's message is safe to show.** `project/config.test.ts` walks every shipped source file in the repository and fails on any module that declares a message-safety filter of its own — a function named for the safety of a reason, or its own absolute-path recognizer, the constant no copy of this managed to do without. Proven by planting a fourth copy in the vite plugin and watching it name the file. De-coloring is not flagged: `dev/logging.ts` strips ANSI to render a log line, and formatting is not a decision about what an adopter may be told.

- [#213](https://github.com/pithy-sh/pithy/pull/213) [`0ff0cd5`](https://github.com/pithy-sh/pithy/commit/0ff0cd54cb926a015b3bac7383976a36729788d4) Thanks [@kingmesal](https://github.com/kingmesal)! - One walk, and now a gate that says so instead of a changeset.
  
  [#185](https://github.com/pithy-sh/pithy/issues/185) consolidated six private traversals into `packages/cli/src/ci/sourceFiles.ts` and its changeset claimed *"every reader of this tree's own source now goes through `ci/sourceFiles.ts`"*. That sentence was wrong. Five walks were never migrated, and nothing noticed for two releases, because a release note is not something a build can fail on. Every hardening since reached the shared walker and none of them: [#185](https://github.com/pithy-sh/pithy/issues/185)'s own ENOENT tolerance, and [#192](https://github.com/pithy-sh/pithy/issues/192)'s exclusion of the vendored `packages/cli/templates` copy.
  
  Four are routed now. `capabilities/secretBackends.test.ts`, `audit/originColumns.test.ts` and `migrations/orders.test.ts` walked each package's `src` with a bare `statSync`, which throws on an entry that vanished between the listing and the probe. `orders.test.ts` was the worst of the three and not in the way it looked: the throw was caught by a `try` meant for a package with no sources, so a vanished file skipped **the whole package** silently and the failure surfaced as `DECLARED names a constant no capability declares any more` — the wrong sentence about the wrong thing. `capabilities/entitlementGap.ts` is the one that was not a test: it runs inside `pithy doctor` and `pithy dev`, over a directory the adopter is editing while it runs. All four now skip a directory they cannot list, drop a file that vanished before the read, and refuse to descend a symlink. The sets they derive are unchanged, file for file.
  
  `tooling/license-headers/src/workspace.ts` is not routed, and that is written down rather than left quiet. `tooling/*` cannot resolve `@pithy-sh/cli` — the workspace installs isolated, the package declares no such dependency, and a relative import out of `src` is refused by its `rootDir`. Routing it means adding that edge to a manifest or moving the walk somewhere both trees reach. Neither was chosen by default.
  
  The claim is now a gate. `ci/sourceFiles.test.ts` reads every `.ts` in the repository, tests and `.github/scripts` and `tooling/` included, and fails on any module that defines a function which lists a directory and calls itself. Four walks are declared with a written reason: three that cannot reach the primitive — `ui-react`'s template manifest test, whose package the CLI depends on, and the two in `tooling/license-headers` — and one that can and has not, `.github/scripts/planShards.ts`, which is listed as debt with a ratchet. `readdir(dir, { recursive: true })` is deliberately not banned: Node walks that one, so it cannot drift from the primitive the way six hand-written copies did.
  
  Two claims in [#202](https://github.com/pithy-sh/pithy/issues/202) did not survive the code, and are recorded here so the next reader does not chase them. **None of the five saw the vendored `packages/cli/templates` copy** — all three repo-source walks rooted at `packages/<pkg>/src`, and the copy is a sibling of `src`, not a child. **`entitlementGap.ts` never walked this tree at all**; it walks the adopter's Worker, which is why its exposure was at runtime rather than in a red suite, and why its `readdir` was already ENOENT-tolerant while the `readFile` after it was not.

- [#57](https://github.com/pithy-sh/pithy/pull/57) [`24ae9cd`](https://github.com/pithy-sh/pithy/commit/24ae9cd339894399b424506902bcf7076ff6530b) Thanks [@kingmesal](https://github.com/kingmesal)! - New package: `@pithy-sh/audit` — a D1-backed, queryable audit trail with a core emit seam and a CLI companion emitter, so both Workers and CLI commands record who did what, when, and whether it succeeded — attributed to the right CF actor. Core gains the `emit()` audit seam, the `audit/*` error codes, and the shared `withD1Retry` helper; `@pithy-sh/cloudflare` gains a user/token identity reader for actor resolution.

- [#220](https://github.com/pithy-sh/pithy/pull/220) [`b37e6c2`](https://github.com/pithy-sh/pithy/commit/b37e6c2ed52a8d1c506393977b06de6027fade36) Thanks [@kingmesal](https://github.com/kingmesal)! - The planner that decides which tests run no longer has a walk that can take them all down.
  
  `.github/scripts/planShards.ts` weighs every package by counting the `*.test.ts` files under its `src`, and it counted them with its own traversal: a guarded `readdirSync` and a bare `statSync`. That is [#185](https://github.com/pithy-sh/pithy/issues/185)'s race, unhardened, in the one script every test job in the matrix is gated on. An entry that vanished between the listing and the probe threw out of `testFileCount`, out of `runnables`, out of `main`, and the `plan` job died — and a workflow that plans nothing is green. It now calls `sourcePaths` from `packages/cli/src/ci/sourceFiles.ts`, which skips a directory it cannot list, drops a file that vanished before the read, and refuses to descend a symlink.
  
  It plans identically. Measured on one saved `turbo run test:node test:workers --dry=json` payload piped through both versions, on the full graph and on two filtered scopes: byte-identical output. Per package, all 23 workspace directories: identical weights.
  
  The import constraint that made this look harder than it is holds, and it is the reason the shared walker imports nothing but `node:fs` and `node:path`. The `plan` job in `ci.yml` has no `bun install` step — a dry run reads the workspace manifests and nothing else, and that job is pure latency in front of every test job. `planShards.ts` now imports two `node:` builtins and one relative path; that module imports two `node:` builtins. No bare specifier in the graph, and it runs to completion in a tree with no `node_modules` in any ancestor.
  
  **`NOT_YET_ROUTED` is empty and its ratchet is zero.** The list of walks that merely had not been routed no longer has anything on it, and the gate in `ci/sourceFiles.test.ts` will not let it grow.
  
  `tooling/license-headers` was decided rather than left implied, and the decision is **leave it separate** — recorded where the exception is, so it costs an argument to change. The edge was one manifest line, and refusing it is about direction: that package is the gate that stamps `packages/cli`'s own headers and it runs in `lint-staged` on every commit, so making the linter a dependent of the largest thing it lints points the graph backwards and pulls every CLI change into its `--affected` set. What the edge would have bought was priced instead of assumed. Two of the three properties are already in that walk — a symlink is not descended, and the vendored `packages/cli/templates` is out of range because it reads `<pkg>/src` and the copy is a sibling of `src`. The third, [#185](https://github.com/pithy-sh/pithy/issues/185)'s unguarded listing, needed no dependency at all: `workspace.ts` now skips a directory it cannot list, with a test that fails without it.
  
  One reason in [#202](https://github.com/pithy-sh/pithy/issues/202)'s exception list did not survive being checked, and is corrected. `audit.ts` cannot be routed, but **not** because the primitive skips `templates` — it skips `packages/cli/templates` by path and nothing else, so the root starter and `packages/ui-react/templates` are both kept, and the copy it does skip is a byte-for-byte duplicate that exists only between `prepack` and `postpack`, which the license audit should want skipped rather than reported under a path `postpack` deletes. The real blocker is direction of narrowing: `templateFiles` wants every file at every depth, and the primitive skips dotted directories with no option to stop — that rule is what keeps `.smoke-*`, `.e2e-*` and `.worktrees/` out of every other caller. `keep` chooses which files are taken; nothing widens which directories are entered.

- [#205](https://github.com/pithy-sh/pithy/pull/205) [`24cb3cb`](https://github.com/pithy-sh/pithy/commit/24cb3cbf354ca577af4365b7ad33748932dc7607) Thanks [@kingmesal](https://github.com/kingmesal)! - The port-registry lock's retry budget is injectable, so a test stops racing its own timeout ([#194](https://github.com/pithy-sh/pithy/issues/194)).
  
  `LOCK_MAX_ATTEMPTS` (50) × `LOCK_RETRY_DELAY_MS` (100) is 5000ms, and 5000ms is vitest's default
  timeout to the millisecond. `ports.test.ts > lock staleness > does NOT reclaim a fresh lock` asserts
  that a lock still inside its staleness window is not stolen, so it must exhaust every retry to pass —
  and exhausting them costs exactly the timeout. It passed on an idle machine, failed on a loaded one,
  and [#173](https://github.com/pithy-sh/pithy/issues/173) made this suite run on every pull request.
  
  `allocatePortBlock`, `freePortBlock` and `reclaimPortBlocks` now take an optional `lock` budget.
  Production values are the defaults and nothing in the CLI passes it; the test passes three attempts at
  10ms and runs in 33ms instead of 5028. The assertion is unchanged — a fresh lock survives a spent
  budget, whatever its size — and still goes red if the reclaim is made unconditional.
  
  The refusal now names the budget it actually spent rather than the constant, and the defaults are
  asserted, so the seam cannot become a way for production to acquire a different one quietly.
  
  Three other retry loops in the CLI have production constants of the same shape — `verifyDeploy`'s
  5 × 1000ms, `vectorProvisioner`'s 10 × 1000ms, `orchestrator`'s 5000ms shutdown grace. All three
  already inject their sleep, and no test in the tree waits on a real one. This was the only holdout.

- [#213](https://github.com/pithy-sh/pithy/pull/213) [`0ff0cd5`](https://github.com/pithy-sh/pithy/commit/0ff0cd54cb926a015b3bac7383976a36729788d4) Thanks [@kingmesal](https://github.com/kingmesal)! - The last two readers throwing node's error at an adopter now say a sentence ([#203](https://github.com/pithy-sh/pithy/issues/203)).
  
  `readRcFile` (`platform/rc.ts`) and `nodeMediaFs.readText` (`seed/media.ts`) rethrew node's own error for
  any failure that was not `ENOENT`. An adopter whose `.zshrc` would not open got a bare `EACCES` and a
  stack trace, which is the failure this repository's error model exists to prevent — and it got it from
  `pithy alias` and `pithy doctor`, the two commands most likely to be run *because* something is already
  wrong.
  
  Both go through `readOptionalFile`'s `unreadable` callback now, so both refuse with a `PithyError` naming
  the file and what to do about it. The errno stays in `detail`, which the HTTP codec strips; node's error
  stays as `cause`; no byte of either file reaches the message, because an rc file is where a developer
  keeps `export GITHUB_TOKEN=…` and a media sidecar sits beside credentials of its own.
  
  They were like this deliberately. [#197](https://github.com/pithy-sh/pithy/issues/197) routed six hand-written `ENOENT` branches under a strict
  no-behavior-change constraint, and `readOptionalFile`'s callback returns a `PithyError` by construction —
  so it could not express "rethrow node's error", and these two went through `readFileOutcome` instead. That
  was correct for that change and is the follow-up it implied. `readFileOutcome` now has one caller,
  `capabilities/manifests.ts`, which needs it for the reason it exists: a read that must answer for fifteen
  other packages cannot throw.
  
  `pithy alias` is unchanged on a readable rc file and refuses cleanly on an unreadable one. `pithy doctor`
  already failed on an unreadable rc file — it now fails with a sentence instead of a stack.

- [#201](https://github.com/pithy-sh/pithy/pull/201) [`bd9899e`](https://github.com/pithy-sh/pithy/commit/bd9899edc6af695a1ac795e83ff4cb073fd2d929) Thanks [@kingmesal](https://github.com/kingmesal)! - Only `ENOENT` means the file is not there, and now it means it in one place.
  
  Three readers had each learned that separately, and each one had cost something first: a `.dev.vars` rewritten from an empty base over a file full of values the process never saw, a `dev.json` that would have been replaced along with a developer's dev-login preferences, and a capability that vanished from `pithy add --list` because its manifest was present and unreadable. The rule is one sentence, and it had been written three times in three files.
  
  `readOptionalFile` in `project/` is that sentence, once. It answers with the file's bytes, `null` for `ENOENT` and nothing else, and a `PithyError` naming the path and the errno for every other failure — with node's own error carried as `cause` and not a byte of the file in the message. `readFileOutcome` beside it gives the same three answers as a value, for the caller that was asked about sixteen packages and must still answer for the other fifteen. What stays at each call site is the sentence an adopter reads, which is `.dev.vars`-shaped or `dev.json`-shaped and belongs there; what moved is the decision about which errno means absence.
  
  A build-failing gate states the invariant rather than naming the three: **a module that puts bytes on disk must not read a file and discard the failure.** It reads every package's source through the one walk in `ci/sourceFiles.ts`, sees the `.catch` form and the `try` form alike, and takes an alias or a namespace import with it. Scoping it to modules that write is what keeps it free of false positives — `doctor` discards on purpose, because a diagnostic has to work in the environment it exists to diagnose and can destroy nothing it failed to read. Eight discards that cost nothing are written down with the reason they cost nothing; five that could cost something are written down with what they would cost, as a list that may only shrink.

- [#237](https://github.com/pithy-sh/pithy/pull/237) [`96e5f51`](https://github.com/pithy-sh/pithy/commit/96e5f5120fd496665bb1019d8465183ae9e02e5a) Thanks [@kingmesal](https://github.com/kingmesal)! - Four commands resolved the default Cloudflare account, because the parameter was optional.
  
  `pithy env`, `pithy migrate`, `pithy deploy`'s pending-migration count, and the `pithy testers` roster commands all reached `<config>/cloudflare.json` regardless of what the project's `pithy.config.ts` named. A project on a `cloudflare.accountName` got another account's credentials from every one of them — no name, no pin, no refusal, which is the exact state [#206](https://github.com/pithy-sh/pithy/issues/206) exists to prevent. `pithy migrate --env staging` is the one that matters: `migrateProject`'s own docstring says a remote migration alters a real schema and the wrong credentials run it against another company's database, and the command that invokes it did not supply the account.
  
  All four now pass `projectCloudflareAccount(projectDir)`. Two projects on one machine naming different accounts each resolve their own credentials file, and a pinned `cloudflare.accountId` that disagrees refuses before any network call.
  
  **The cause was that the parameter was optional, not that four people forgot.** `account?: T | null` reintroduces the failure mode a required argument removed: `null` is the deliberate "this project names none", an omission is indistinguishable from it, and it costs nothing to write. `buildEnvInventory` now takes a **required** `account`, so omitting it is a type error.
  
  `cloudflare/accountArgument.test.ts` — the gate holding every deliberate `account: null` to a written reason — could not see an omission, which is why all four passed it. It now walks the shipped source for *optional* account declarations too, in both shapes the compiler permits: an `account?:` property and an `account: … = null` default. Four remain, each listed with what it would cost to make it required. A fifth cannot appear quietly.
  
  `pithy env`'s `accountId` schema said the value comes "from `.dev.vars` or the environment". `.dev.vars` has not been a credential source since [#182](https://github.com/pithy-sh/pithy/issues/182); it names the file it actually reads.

- [#205](https://github.com/pithy-sh/pithy/pull/205) [`24cb3cb`](https://github.com/pithy-sh/pithy/commit/24cb3cbf354ca577af4365b7ad33748932dc7607) Thanks [@kingmesal](https://github.com/kingmesal)! - One module decides what a failed file read means ([#197](https://github.com/pithy-sh/pithy/issues/197)).
  
  The last six readers that spelled the `ENOENT` branch out by hand now go through `readOptionalFile`:
  `devSecrets/file.ts`, `project/devVars.ts`, `platform/rc.ts`, `feature/manifest.ts`, `feature/ports.ts`
  and `seed/media.ts`. All six were correct. They were six copies of one sentence, and a copy is what the
  seventh author reads instead of the original — which is how this repository got three data losses from
  the same line.
  
  Nothing an adopter sees changed. Each call site kept its own message, action and error class through
  `options.unreadable`; the two that rethrow node's own error untouched kept doing that through
  `readFileOutcome`. Every existing test at the six passed unmodified.
  
  What it buys is the gate. It was *a module that writes must not read a file and discard the failure* —
  scoped that way because the rule everyone wants has 32 producers in this tree, and its stated cost was
  that a reader which writes nothing is invisible to it, which is the axis the third defect came in on.
  The new rule alongside it is **only `readOptionalFile.ts` may name `ENOENT` where a file's contents were
  read**: no allowlist, no judgment about which modules write, and no evading it by aliasing an import. A
  probe's errno and a write's errno are untouched — `scaffold.ts` and `atomic.ts` are the rule applied,
  not exempted from it.
  
  The discard rule stays beside it, because the shortest wrong thing — `.catch(() => null)` — names no
  errno at all and the new rule cannot see a silence. Its two lists are re-earned against that split
  rather than carried over.

- [#195](https://github.com/pithy-sh/pithy/pull/195) [`10c65c5`](https://github.com/pithy-sh/pithy/commit/10c65c5be50dfec0c9f3d838fbed7e2b17c08319) Thanks [@kingmesal](https://github.com/kingmesal)! - A module that imports `cloudflare:workers` exports nothing a non-runtime module could want.
  
  That has been the rule since [#172](https://github.com/pithy-sh/pithy/issues/172) and [#180](https://github.com/pithy-sh/pithy/issues/180) — the same defect twice, where a Node-side caller imported a constant out of a Durable Object module and got the whole Workers runtime behind it. The symptom is `Could not load pithy.config.ts`, which names the config rather than the import, and [#172](https://github.com/pithy-sh/pithy/issues/172) cost real time for exactly that reason.
  
  Three modules still offered one. `REFRESH_BATCH_CHUNKS` moves from `leaderboard`'s `rank/worker.entry.ts` to `rank/materialize.ts`, beside the chunk size it is counted in. `auditLogEmit` and `logReconcileReport` move from `payments`' `workflows/worker.ts` to `workflows/report.ts`, and `logPassComplete` and `logCohortFailure` from `testers`' `workflows/worker.ts` to its own `workflows/report.ts`. Each runtime module imports from its pure sibling; nothing else changes for a caller, and none of the five was live.
  
  `configEntrypoints.test.ts` now states the invariant rather than listing the files. It reads every runtime module in the tree and requires each value export to be a class extending a `cloudflare:workers` base, or the worker's default handler — a type export is free, since it erases. Enumerating known instances is what produced the second and third of every defect class here, so this asks the question about the module.
  
  The two `report.ts` modules' tests are node tests now. They were workers-project tests only because the functions sat beside a `WorkflowEntrypoint`; that they load in a plain Node process at all is the proof.

- [#237](https://github.com/pithy-sh/pithy/pull/237) [`96e5f51`](https://github.com/pithy-sh/pithy/commit/96e5f5120fd496665bb1019d8465183ae9e02e5a) Thanks [@kingmesal](https://github.com/kingmesal)! - Four `--json` key names carried two types each. Each now names what it holds.
  
  `if (result.removed)` was true for `pithy alias --remove`'s `boolean` and for `pithy feature sync`'s non-empty `string[]`. `result.revoked` was a yes/no on `pithy dashboard revoke-key` and a count on `pithy token revoke`, where `0` is an ordinary answer and `false` is a different claim. Neither reading errors; both just answer wrongly. Renamed on the outlier's side, before publication freezes them:
  
  - `pithy feature create --json` reports `worktreeCreated`, not `created`. `pithy ui add --json` emits a `created` of its own that is the list of files it wrote — one name for "what was created" and for "whether it was". The subject is already in the payload beside it, and `feature destroy` had settled the convention anyway with `portsFreed`, `worktreePruned` and `branchDeleted`.
  - `pithy feature sync --json` reports `addedWorkers` and `removedWorkers`. `removed` is a `boolean` on `alias` and on `dashboard disconnect`; this is a list of worker names. `added` is renamed with it because the two are read together, and half a qualified pair invites the misreading the qualification is for.
  - `pithy feature destroy --json` reports `deletedResources`. `pithy vector reset --json` emits `deleted` as a `string[]` of index names where this is `{kind, name, id}[]` — two collections under one name, the harder half to notice, since both are truthy and both have a `length`. It also now sits opposite `provision`'s `resources`, which is the list it undoes.
  - `pithy token revoke --json` reports `revokedCount`. Every other `<verb>ed` key in the CLI is a boolean.
  
  A fifth, `skipped`, was not a collision at all. `payments reconcile` and `vector reprocess` each pass a deployed Workflow's return value straight out under `report`, and their pages spell out what that object holds — `pages`, `scanned`, `skipped` — in a second table. The scan that records shared names was reading that table as the command's own keys. The CLI has one top-level `skipped`, on `pithy ui add`, and it is unchanged; the scan reads the table header now, which also drops `pages` and `scanned` from the shared register and narrows `dryRun` to the two commands that really share it.
  
  The register gained the half of "one key, one meaning" that is decidable. Every shared name's **type** is declared and asserted against the pages, so two pages describing one key differently have to be read together before either lands. Four names still disagree and are listed with the types they disagree on, rather than muted: `alias`, `project` and `workers` are all one shape — `pithy doctor`'s and `pithy dev`'s payloads are reports, and a report's blocks take the bare noun a result elsewhere spends on a scalar — and `environments` is a `string[]` of names in four commands and an `object[]` of records in `secrets status`.

- [#195](https://github.com/pithy-sh/pithy/pull/195) [`10c65c5`](https://github.com/pithy-sh/pithy/commit/10c65c5be50dfec0c9f3d838fbed7e2b17c08319) Thanks [@kingmesal](https://github.com/kingmesal)! - One walk over this tree's source, so a tripwire cannot flake on somebody else's teardown.
  
  `project/atomic.test.ts`'s rename tripwire read every source file in the repository and descended into `packages/cli/.smoke-*` and `.e2e-*` — whole projects other suites scaffold and delete while it walks — and into `.worktrees/`, a second checkout of this repository read as if it were this one. A full-suite run failed with `ENOENT … packages/cli/.smoke-OXGbGb/pithy.config.ts`. Timing-dependent, so it passes locally and fails in CI or the reverse, which is the worst shape for a gate whose job is to fail the build honestly. A tripwire that flakes gets muted, and a muted tripwire is the defect it was built to catch, shipping.
  
  Every reader of this tree's own source now goes through `packages/cli/src/ci/sourceFiles.ts`. It skips dotted directories — `.github` excepted, since its scripts are source CI runs — never descends a symlink, and treats a directory it cannot list and a file that vanished between the listing and the read as skipped rather than fatal. A file that is not there is not a file that breaks a rule.
  
  Migrated: the rename tripwire (`project/atomic.test.ts`), the follower and recursive-delete tripwires (`project/scaffold.test.ts`), the editor tripwire (`platform/editor.test.ts`), the runtime-export gate (`capabilities/configEntrypoints.test.ts`), and CI's change planner (`.github/scripts/crossPackageReads.ts`), which still imports nothing but `node:fs` and `node:path` so it runs before `bun install`.
  
  Six traversals were six places to get the same two things wrong separately, and they had: [#157](https://github.com/pithy-sh/pithy/issues/157)'s was hardened when it was written and `atomic.test.ts`'s was not. There is one now, and it has its own tests.

- [#205](https://github.com/pithy-sh/pithy/pull/205) [`24cb3cb`](https://github.com/pithy-sh/pithy/commit/24cb3cbf354ca577af4365b7ad33748932dc7607) Thanks [@kingmesal](https://github.com/kingmesal)! - Stop the test suite reaching the operator's machine and the operator's account.
  
  Two defects, one shape. `bun run test` minted 36 real AES master keys into a maintainer's `~/.config/pithy` and wrote `SECRETS_STORE_ID` into their real `cloudflare.json`, because `addBootstrap.test.ts` passed no seam and nothing made the config directory fake ([#200](https://github.com/pithy-sh/pithy/issues/200)). Every unit suite that resolved a credential was talking to a live Cloudflare account, because `cloudflareEnv` overlays `process.env` per key — by design, so CI can pass credentials with no file — and anyone who has run `pithy deploy` has a token exported ([#198](https://github.com/pithy-sh/pithy/issues/198)). Both were fixed once, in one package, leaving the other twenty-one exposed.
  
  Three layers, because the seam has to be impossible to forget rather than easy to remember.
  
  A repo-root `vitest.setup.ts` gives every test file its own throwaway `PITHY_CONFIG_DIR`, and every project in every package loads it. `vitest.shared.ts` exports `NO_ACCOUNT` — every `CLOUDFLARE_ENV_KEYS` name blanked, derived from the list rather than copied from it, so a fifth key is covered by the commit that adds it — and every unit project states it. Integration projects deliberately do not: reaching a real account is the whole of what they are for.
  
  **And `stateDir` refuses.** It is the single resolver behind dev secrets, dev preferences, `cloudflare.json` and the notifier state, so the invariant is checkable in one place: under vitest it answers from `PITHY_CONFIG_DIR` or from seams the caller passed, and never from `process.env` or `os.homedir()`. A safe default still lets a test opt back into the real directory by accident; a resolver that refuses cannot. A suite that means the real directory says so with `PITHY_ALLOW_REAL_CONFIG_DIR=1`, once, where a reviewer can see it. Nothing outside vitest is affected — a real `pithy` run never reaches this.
  
  The gate is `packages/cli/src/ci/testIsolation.test.ts`. It **loads** each config and inspects the object vitest is handed rather than reading the source, because [#198](https://github.com/pithy-sh/pithy/issues/198)'s first guard was a second `env:` key on one object literal, which JavaScript discards without a word — the file said covered and the run was not, for a fortnight. A guard that is present but inert now fails exactly like a missing one, as does one stated at the wrong nesting level: a root `env` reaches an inline project and a root `setupFiles` does not, so where a guard goes is measured rather than assumed.
  
  Workers projects are exempt, structurally rather than by judgment: workerd does not inherit the host environment, so there is no ambient credential to blank and no real home directory to resolve.
  
  Verified with a credential pair exported and no ambient `PITHY_CONFIG_DIR`: 2,384 CLI tests, plus the `cloudflare`, `secrets`, `core` and `audit` suites, and `~/.config/pithy` byte-identical before and after. Every socket the run opened went to `127.0.0.1`. Cleaning up a machine polluted by the old behavior is documented in `CONTRIBUTING.md`.

- [#220](https://github.com/pithy-sh/pithy/pull/220) [`b37e6c2`](https://github.com/pithy-sh/pithy/commit/b37e6c2ed52a8d1c506393977b06de6027fade36) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy doctor` stops reading a failed config as a project that declares nothing.
  
  [#199](https://github.com/pithy-sh/pithy/issues/199) fixed the producer: `resolveDevSecretsTargets` answers `{ targets, unresolvable }`, so a `pithy.config.ts` that will not import is a field rather than an absence. The consumers still took the lossy list, and each read "this Worker could not be asked" as "this Worker declares nothing". Registries merge project-wide, so a healthy sibling does not rescue the answer: its registry is real, and it is not the project's.
  
  **`doctor` was silent in the one state it was written for.** `checkDevSecrets` returned `null` for an empty target list, over a comment reading "`null` means no Worker composes `secrets`" — which was also every Worker's config failing to import. The whole `Dev secrets:` block disappeared. Same shape as [#166](https://github.com/pithy-sh/pithy/issues/166): a line that vanishes in the report that needed it. It reports now, first in the block, because it explains every line under it:
  
  ```
  Dev secrets:
    replay-board's pithy.config.ts would not import, so nothing here knows what it declares. …
    MYSTERY_KEY is in .dev.vars, and nothing here can say what reads it while replay-board will not import. Fix that first.
  ```
  
  It reports and does not refuse: the rest of the report — Cloudflare reachability, project health, the secrets paths — still prints. A diagnostic that dies on what it is diagnosing is worse than one that names it.
  
  The rule under it is one line: **`unread` is a negative claim, and a registry nobody could read is exactly what might have declared it.** `credential`, `secret` and `binding` survive a partial resolution because each rests on positive evidence — a fixed credential list, a registry that did declare the name, a composition that does want it. So a fifth root-key state, `unclassified`, is what is left when the only remaining answer would have been an inference from a file nobody could open. `devVarsLocal` withholds `devOnly` and `checkDevSecrets` withholds `undeclared` on the same rule, both of them negative claims.
  
  `--json` carries `unresolvable` on `devSecrets` and `devVars`, each entry naming the Worker, its directory and the reason. A `devSecrets` object carrying one is how a script tells "nothing loaded" from the `null` that now means only what it says: this project composes no secrets.

- [#213](https://github.com/pithy-sh/pithy/pull/213) [`0ff0cd5`](https://github.com/pithy-sh/pithy/commit/0ff0cd54cb926a015b3bac7383976a36729788d4) Thanks [@kingmesal](https://github.com/kingmesal)! - Say when a Worker's config will not import, instead of treating it as a Worker that declares nothing.
  
  Since [#179](https://github.com/pithy-sh/pithy/issues/179) a `cf-secrets-store` secret is materialised only from the registry, which means only if the Worker's `pithy.config.ts` imports. That is the right rule — a registry nobody can read has no honest answer about which secrets a Worker gets, and the previous answer came from the `dev.json` copy [#179](https://github.com/pithy-sh/pithy/issues/179) exists to delete. But the failure reached every consumer as an *absent target*, and an absent target is also what a project that never composed `secrets` looks like. The two states were indistinguishable, so nothing reported the one that mattered.
  
  `pithy dev` was where that landed. A project whose config had a typo had its `.dev.vars` regenerated down to its header, started the Worker with no bindings, and printed one line: `Starting replay-board.` Not a word about the config. `pithy seed` and `pithy doctor` both name an unloadable config for their own reasons and were never affected; `pithy dev` is the command an adopter is actually running while they edit that file.
  
  `resolveDevSecretsTargets` replaces the array with `{ targets, unresolvable }`, so a failure is a field a caller has to drop on purpose rather than an absence it takes by default. `pithy dev` now says, every run until it is fixed:
  
  ```
  replay-board starts with no bindings of its own: its pithy.config.ts did not import,
  so nothing knows which secrets it declares and none reached apps/board/.dev.vars.
  Could not load …/apps/board/pithy.config.ts. …
  ```
  
  Consequence first, then the cause, in one sentence — the adopter is mid-edit with the wrong suspect in mind, and two facts in two blocks is them correlating it.
  
  Resolution is also per Worker now. `resolveWorkers` fans out and throws on the first bad config, so one Worker's typo cost every healthy sibling in the project its registry, and therefore its secrets, for a file it does not own. A failure costs exactly one Worker.
  
  A tripwire pins the four remaining callers of the lossy list — the three `pithy doctor` checks and `pithy add` — by name, so a fifth has to add itself and read why. This defect class reached four independent producers before anyone noticed; a count would have passed while one was swapped for another.

- [#205](https://github.com/pithy-sh/pithy/pull/205) [`24cb3cb`](https://github.com/pithy-sh/pithy/commit/24cb3cbf354ca577af4365b7ad33748932dc7607) Thanks [@kingmesal](https://github.com/kingmesal)! - The source walk no longer reads the starter template twice while a pack is in flight.
  
  `packages/cli/templates` is the copy of the repo root's `templates/starter` that `prepack` vendors in and `postpack` takes out again. It is not dotted, so the walk in `ci/sourceFiles.ts` descended into it and reported five template sources under two paths at once — the real one and the copy. Every tripwire that reads this tree's own source got a different answer depending on whether a pack was running: the rename tripwire, the recursive-delete and follower tripwires, the `$EDITOR` gate, the runtime-export gate, and CI's change planner, which would have picked up the starter's own `bindings.workers.test.ts` as a `packages/cli` test file and planned suites on it.
  
  It cannot be dotted and it cannot move. `files` in the CLI's manifest carries exactly that path, and that is the whole mechanism by which a published `@pithy-sh/cli` ships a starter at all ([#143](https://github.com/pithy-sh/pithy/issues/143), [#152](https://github.com/pithy-sh/pithy/issues/152)). So the walk skips it by where it is — by path, never by name, because the repo root's `templates/` is the source of truth those same tripwires exist to read.
  
  Skipping is right whether or not a pack is running. It is a file-by-file copy of a directory the walk already visits, so descending into it can only ever report a source twice, under a second path that `postpack` is about to delete. A pack that fails after `prepack` never runs `postpack` and leaves the copy behind for good — gitignored, so `git status` says nothing — and then the duplicate is permanent rather than transient. Nothing flaked today because no template source breaks a rule; the one that eventually does would have gone red or green on timing, naming a file nobody could open ([#192](https://github.com/pithy-sh/pithy/issues/192)).
  
  `bun run pack:verify` and `packaging.test.ts` are unchanged.

- [#237](https://github.com/pithy-sh/pithy/pull/237) [`96e5f51`](https://github.com/pithy-sh/pithy/commit/96e5f5120fd496665bb1019d8465183ae9e02e5a) Thanks [@kingmesal](https://github.com/kingmesal)! - All five `pithy worker` subcommands name a Worker the same way, and `worker add` reports the port it just pinned.
  
  `add`, `list`, `remove` and `rename` reported `name` — and it was the `apps/` **directory** in `add` and the **deployed script name** in the other three. One key, two meanings, with nothing in the payload saying which; the two coincide whenever a project and its Worker are named alike, which is what kept it hidden. `sync` had been fixed already, in [#144](https://github.com/pithy-sh/pithy/issues/144), and the doc comment on `workerIdentity` has been describing this exact ambiguity ever since. All five now carry that function's `worker` and `deployedAs`. `name` is gone rather than redefined: a payload carrying both spellings would leave every consumer of the old one reading whichever half it happened to be written against.
  
  `worker add` looked its new Worker's port up by the `apps/<dir>` basename the adopter typed. The port registry is keyed on the deployed name, so the two could never match — inside a feature worktree the payload reported `"port": null` beside `"reconciled": true`, and the human path then offered to assign a port that a reconcile had just assigned. The lookup uses the name the registry uses, and the human path has three states instead of two, so the sentence about assigning a port is only printed where none has been.
  
  `pithy worker list` prints the `apps/` directory beside the deployed name it already led with. Neither can be inferred from the other, and the command that exists to say what a project has should say both.

- [#205](https://github.com/pithy-sh/pithy/pull/205) [`24cb3cb`](https://github.com/pithy-sh/pithy/commit/24cb3cbf354ca577af4365b7ad33748932dc7607) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy ui` never rebuilds a `pithy.worker.jsonc` it could not read ([#196](https://github.com/pithy-sh/pithy/issues/196)).
  
  `readManifestDocument` answered `{}` for every read failure. `pithy ui add` then merged its `dev` and
  `ui` blocks into that empty base and renamed the result over the file — so a manifest that was **there**
  and did not open (`EACCES` after a mode change, `EISDIR`, `EIO` on a failing disk) came back holding two
  blocks and nothing else, with the run reporting Done. Every binding, route and comment the adopter had
  written was gone.
  
  This is [#142](https://github.com/pithy-sh/pithy/issues/142) with a different file name. `pithy.worker.jsonc` is committed rather than gitignored, so
  the loss was recoverable from git — but only by someone who noticed before committing over it.
  
  The read goes through `readOptionalFile` now: only `ENOENT` starts from an empty document, and anything
  else refuses by path and errno before a byte is written. An absent manifest still reads as empty, which
  is what `pithy ui add` needs on a worker that has never had a front end.
  
  The rebuild's other half was checked and is sound: the document is round-tripped whole, so every block
  this writer does not own survives a `pithy ui add`. That is now pinned by a test rather than by reading
  the code.
- Updated dependencies [[`5367798`](https://github.com/pithy-sh/pithy/commit/5367798875f200a46ec7e7a51c223e39a8b83380), [`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64), [`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64), [`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64), [`5d2eae2`](https://github.com/pithy-sh/pithy/commit/5d2eae2d68a3f7cb03f0bbd9164a21bf1324b414), [`bd6b339`](https://github.com/pithy-sh/pithy/commit/bd6b339d155ee5ec0746f42f5fb0e39d21a8f33d), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`bd9899e`](https://github.com/pithy-sh/pithy/commit/bd9899edc6af695a1ac795e83ff4cb073fd2d929), [`bd9899e`](https://github.com/pithy-sh/pithy/commit/bd9899edc6af695a1ac795e83ff4cb073fd2d929), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`84beb3b`](https://github.com/pithy-sh/pithy/commit/84beb3b050b9f3643cfee9a11578a780cabd08df), [`35aabdd`](https://github.com/pithy-sh/pithy/commit/35aabdd1f1153ac0ccedff35f224cf9ac596daa2), [`5e93279`](https://github.com/pithy-sh/pithy/commit/5e9327927c0f59e1d94387f2880ddba0043ec600), [`30c6404`](https://github.com/pithy-sh/pithy/commit/30c6404bfe7b17821daf4ec9458b56939866aa14), [`e38b5ff`](https://github.com/pithy-sh/pithy/commit/e38b5ffefcf9a48e61a34da8811188bee3ea74c9), [`d597eb3`](https://github.com/pithy-sh/pithy/commit/d597eb3c6f07c8bb47f5c00c19f7402f8327a46d), [`984073c`](https://github.com/pithy-sh/pithy/commit/984073c9ac9d6dc9b6867d45d43eee2969b2bf76), [`e04870f`](https://github.com/pithy-sh/pithy/commit/e04870fab31169f0721e9625ef8609f66a0a9f5d), [`27be7e1`](https://github.com/pithy-sh/pithy/commit/27be7e18ec4b014ab9a45785ae34802920c7ccc0), [`7c5b11b`](https://github.com/pithy-sh/pithy/commit/7c5b11ba3c0028d6f33ab826aaae4dfb25fa52b8), [`d282ee9`](https://github.com/pithy-sh/pithy/commit/d282ee9088595979b7d830908ac0799ec6a148de), [`7c5b11b`](https://github.com/pithy-sh/pithy/commit/7c5b11ba3c0028d6f33ab826aaae4dfb25fa52b8), [`a75a932`](https://github.com/pithy-sh/pithy/commit/a75a932b642026ed146f24bf63914ce6f0d8943f), [`da4525b`](https://github.com/pithy-sh/pithy/commit/da4525b6097fb2f8eca3a06b4a0e02ad66634b3d), [`5d2eae2`](https://github.com/pithy-sh/pithy/commit/5d2eae2d68a3f7cb03f0bbd9164a21bf1324b414), [`550252e`](https://github.com/pithy-sh/pithy/commit/550252e8304bc1f9a6bf94d440c50f8a6b974616), [`4611470`](https://github.com/pithy-sh/pithy/commit/46114709c054891101aa4339150e522bdc8154eb), [`3a75222`](https://github.com/pithy-sh/pithy/commit/3a752227e5030eb8f01668e1540a057b26cad163), [`7eef492`](https://github.com/pithy-sh/pithy/commit/7eef492699697a1c964da9d54059caef54c51ff9), [`704f8fa`](https://github.com/pithy-sh/pithy/commit/704f8faf6e94aafe115df7d74ac34b1f868b211f), [`08c317c`](https://github.com/pithy-sh/pithy/commit/08c317cd8b897be5e744c7d3483f4126f67b3b8a), [`57c6df1`](https://github.com/pithy-sh/pithy/commit/57c6df11e5e553de8b034aba66db929dbd165c3e), [`0f912a2`](https://github.com/pithy-sh/pithy/commit/0f912a2677ea731d16659cf6d3f5e98b11d3c53f), [`953ff0e`](https://github.com/pithy-sh/pithy/commit/953ff0e3939024c1c00beb95fcb900a9ac22497a), [`16115c4`](https://github.com/pithy-sh/pithy/commit/16115c463287cd9222aaa05f9658020e43ec41b7), [`973d79f`](https://github.com/pithy-sh/pithy/commit/973d79ffbd0f79ff63a2055fd41d44c4529f0a6d), [`67a367b`](https://github.com/pithy-sh/pithy/commit/67a367bb1a52e9120b86f4947e9e4c43451d54e8), [`b0275f0`](https://github.com/pithy-sh/pithy/commit/b0275f0fef37a3c6434df108958c1e2a2bc9ee1e), [`2d014a2`](https://github.com/pithy-sh/pithy/commit/2d014a29940281261a79deaba2d24a61339e3d80), [`3609c2a`](https://github.com/pithy-sh/pithy/commit/3609c2a56e7388e1931dcb52be74390df38d6472), [`1cf67d1`](https://github.com/pithy-sh/pithy/commit/1cf67d1a8f6e94be70643d6e3c4779eb0913612c), [`8eaea90`](https://github.com/pithy-sh/pithy/commit/8eaea90d1a35fd295733f8d33a04b4ce44119211), [`6ba91d8`](https://github.com/pithy-sh/pithy/commit/6ba91d8f967bd42460a81338a3629ce08b51b8a9), [`3ad79d5`](https://github.com/pithy-sh/pithy/commit/3ad79d588d0dbac87003bdbf452443775529d7a3), [`df8362f`](https://github.com/pithy-sh/pithy/commit/df8362f77007dbd9b3248785eaab0231967426ea), [`d0e1744`](https://github.com/pithy-sh/pithy/commit/d0e1744f75cd0520252d36efb7309875fe678327), [`fa29441`](https://github.com/pithy-sh/pithy/commit/fa294411c8169e47f639c92e915fb248110bac08), [`ed1d57e`](https://github.com/pithy-sh/pithy/commit/ed1d57e1befc06a795f2ddd69d5b23c0697b8b53), [`18ca8f6`](https://github.com/pithy-sh/pithy/commit/18ca8f6a6636374e8aaabc12e25fd3de9d2c8716), [`2ad6948`](https://github.com/pithy-sh/pithy/commit/2ad69483ffe68d1afaadb16785eec6aa8e3a597a), [`add3283`](https://github.com/pithy-sh/pithy/commit/add3283159d54341c627a697780660380dd533e3), [`19312ab`](https://github.com/pithy-sh/pithy/commit/19312aba66567a06fa46ef3394711eadd3f8bd1e), [`e9abef5`](https://github.com/pithy-sh/pithy/commit/e9abef565cce1fba9aecfbb3d744915a80d90086), [`8ba0ad0`](https://github.com/pithy-sh/pithy/commit/8ba0ad022abdecc9544e07461f2d427b9c4d3e85), [`ffb4dfe`](https://github.com/pithy-sh/pithy/commit/ffb4dfe135a3b3bb306d9ba7a14aaa7103db14e2), [`832a853`](https://github.com/pithy-sh/pithy/commit/832a853ba486b174a39fb891d1de09b0f3a6a2c8), [`bf0994d`](https://github.com/pithy-sh/pithy/commit/bf0994d403aecd56e686d4f18d33361b02fe2dbc), [`790ef16`](https://github.com/pithy-sh/pithy/commit/790ef163f5d549d19b04e05e81c244af29bb997a), [`de57027`](https://github.com/pithy-sh/pithy/commit/de57027baf1d17e3554ba7da0821224fc2457bb1), [`84e3325`](https://github.com/pithy-sh/pithy/commit/84e332579c3ce5ac2c8e0d4f5e7134a4d8105413), [`1943dc4`](https://github.com/pithy-sh/pithy/commit/1943dc442ce72a081158b65d4053707b668e7d67), [`cf37943`](https://github.com/pithy-sh/pithy/commit/cf37943eb1a7853462f23a55c2dc12fe9a7d5c8f), [`513483b`](https://github.com/pithy-sh/pithy/commit/513483b8476fd6c32ea5e880211b869a2bb8a7cb), [`3bca514`](https://github.com/pithy-sh/pithy/commit/3bca514e9bfbe1bab8ddc62a8da622af252780ea), [`5f1dd10`](https://github.com/pithy-sh/pithy/commit/5f1dd10965494118a94ef5f0f11c1fd8726b9674), [`31542bd`](https://github.com/pithy-sh/pithy/commit/31542bd5318ab126de7fe9c1eeae0221ecaa7d6a), [`fc7f19f`](https://github.com/pithy-sh/pithy/commit/fc7f19f6a4248eef00c98d6e907a14846a99a169), [`6e3c977`](https://github.com/pithy-sh/pithy/commit/6e3c977fe0aa7d0644aeac8a07c4032b5432d764), [`fe6081a`](https://github.com/pithy-sh/pithy/commit/fe6081a7d517789e81b7772ed2dea7a56a2fb745), [`bc3c8ec`](https://github.com/pithy-sh/pithy/commit/bc3c8ec8efb26028878aaf5bac1d276ff159149e), [`cd5c150`](https://github.com/pithy-sh/pithy/commit/cd5c1504739fbf39513cd5b0dc469093007df903), [`5ff5dd1`](https://github.com/pithy-sh/pithy/commit/5ff5dd1ad98c9ab469436c7fa2425e38c0662a18), [`b1bf0fb`](https://github.com/pithy-sh/pithy/commit/b1bf0fbee38e1f2e3854b529502e8046f7327f49), [`998cf04`](https://github.com/pithy-sh/pithy/commit/998cf0466a8a1ff2244feb4b643a6293b778c3cf), [`6bed5b6`](https://github.com/pithy-sh/pithy/commit/6bed5b6f4e88628dd789dec5b3ca77c4cf492e72), [`a2a6e83`](https://github.com/pithy-sh/pithy/commit/a2a6e832b2fde486dc1dfd3fe1e47189d7b872c4), [`c008dc4`](https://github.com/pithy-sh/pithy/commit/c008dc473f016802c8baec33952564a4f83be95c), [`0e72c11`](https://github.com/pithy-sh/pithy/commit/0e72c114da84c2c327db2174eb3a091571db654e), [`441cc56`](https://github.com/pithy-sh/pithy/commit/441cc56be62c067efc83b46ec93d78c0ef6e24c3), [`52a7896`](https://github.com/pithy-sh/pithy/commit/52a7896a425163dd00c751fa9928d4b48e7b177f), [`0d14086`](https://github.com/pithy-sh/pithy/commit/0d140860f5907f04fc362f9f9e4debe2b21328e9), [`97cd84a`](https://github.com/pithy-sh/pithy/commit/97cd84ad01b94e6392de31f48eee7fcd7d23d653), [`a35e37b`](https://github.com/pithy-sh/pithy/commit/a35e37b0b5f9116ecfa633b8f8df968ce67d964d), [`bd0f23c`](https://github.com/pithy-sh/pithy/commit/bd0f23cb5474cd1fadbe870f3cc3156cefa13782), [`afa106f`](https://github.com/pithy-sh/pithy/commit/afa106f9ab58d4664eb2688711fdc925551ead11), [`6226fc4`](https://github.com/pithy-sh/pithy/commit/6226fc48b5ca900d2e35f7c8fb6c29b7bf02b2a2), [`9abb6d3`](https://github.com/pithy-sh/pithy/commit/9abb6d3b84a0f35c88897ebebe10273838dd1562), [`7e7af9d`](https://github.com/pithy-sh/pithy/commit/7e7af9d9ff93b2692e0de920819ea12146cdb6c1), [`a81d012`](https://github.com/pithy-sh/pithy/commit/a81d0123dd13dfb41736927bc47801a6e475a095), [`bc1ddf1`](https://github.com/pithy-sh/pithy/commit/bc1ddf137d253790dc74633b09cb505fb1865bd6), [`1131567`](https://github.com/pithy-sh/pithy/commit/1131567f6a1074d65ecf4bc0129dfe2c4287d0cf), [`47e40ff`](https://github.com/pithy-sh/pithy/commit/47e40ff274e03100da64b87f5af190bf3025f2e4), [`52b27f7`](https://github.com/pithy-sh/pithy/commit/52b27f7f67b5741ead702323d57754f2c07a4aad), [`36a66e7`](https://github.com/pithy-sh/pithy/commit/36a66e70630552c86722c71e62783a42cc094f27), [`36a66e7`](https://github.com/pithy-sh/pithy/commit/36a66e70630552c86722c71e62783a42cc094f27), [`36a66e7`](https://github.com/pithy-sh/pithy/commit/36a66e70630552c86722c71e62783a42cc094f27), [`2ea39d9`](https://github.com/pithy-sh/pithy/commit/2ea39d946f458d78a25fa54f47584cd98a982dfc), [`2ea39d9`](https://github.com/pithy-sh/pithy/commit/2ea39d946f458d78a25fa54f47584cd98a982dfc), [`0986bda`](https://github.com/pithy-sh/pithy/commit/0986bdaac380f740c1fbc2953078f5e23137f356), [`0133b53`](https://github.com/pithy-sh/pithy/commit/0133b53ccec0eb03664bb3ff289a19f4c716d33c), [`8c90e2c`](https://github.com/pithy-sh/pithy/commit/8c90e2c5b22b5a16e8372450af0d8068cfdacd29), [`4ef5951`](https://github.com/pithy-sh/pithy/commit/4ef595178dddfc38e128f16c560cb9aa7769f1ae), [`05fb8b4`](https://github.com/pithy-sh/pithy/commit/05fb8b4c83d0cd2aa923709cc0dac00010b1971d), [`55af6d2`](https://github.com/pithy-sh/pithy/commit/55af6d2e421b8f476901e914124648e0c0ba0334), [`802513a`](https://github.com/pithy-sh/pithy/commit/802513a473828eee404b08d328a912b6b1faa8a4), [`31a7620`](https://github.com/pithy-sh/pithy/commit/31a7620a6bc5a05d43a4ec00cb4395af28fff0a5), [`2337456`](https://github.com/pithy-sh/pithy/commit/2337456baed2faba0372d19d88489eb4ad80254b), [`31dd6e9`](https://github.com/pithy-sh/pithy/commit/31dd6e935b157a5dac4d23eec9ca2f5b60b4f3b3), [`1071ace`](https://github.com/pithy-sh/pithy/commit/1071aceaad8a9d9e4acc9ac8b14c239cdc6ffe31), [`157bb56`](https://github.com/pithy-sh/pithy/commit/157bb5660cd6429c45d617ae79258b7bbcd872a3), [`3d532e5`](https://github.com/pithy-sh/pithy/commit/3d532e57051b854b15444e39d4089e7e0b7184e1), [`c9f2016`](https://github.com/pithy-sh/pithy/commit/c9f2016f3472213f9360bce740cac969f1efb632), [`280c41c`](https://github.com/pithy-sh/pithy/commit/280c41cf562a43d0ec3b84b904b18b3c8b816e9a), [`0966b3f`](https://github.com/pithy-sh/pithy/commit/0966b3f01426857b2024662f6e5f98aac4336411), [`8ee9a7f`](https://github.com/pithy-sh/pithy/commit/8ee9a7faa71f641bdcf362d4c05cd3cd7687c64e), [`b5a35bc`](https://github.com/pithy-sh/pithy/commit/b5a35bc70838c3b4d7ce277bf25b56aadecb5143), [`a9d0368`](https://github.com/pithy-sh/pithy/commit/a9d0368637888d18a136251e41e97de3dd08347b), [`067355c`](https://github.com/pithy-sh/pithy/commit/067355c9eb378744ea2f98a368a5f46a07e74fca), [`818a596`](https://github.com/pithy-sh/pithy/commit/818a59624d1b2fa4370cd713abb66f3bdbbc746f), [`829ead9`](https://github.com/pithy-sh/pithy/commit/829ead903f8b41574f3581d659761e88a2d56d9a), [`b9219d8`](https://github.com/pithy-sh/pithy/commit/b9219d83ab90b7bc69ede9b590f2cc7ee5855d35), [`2bfb410`](https://github.com/pithy-sh/pithy/commit/2bfb41068b43979e5ff127b20bb5193b7a724410), [`8659595`](https://github.com/pithy-sh/pithy/commit/86595955a0f190d7c8efa534c0bfed23e532b21c), [`aaaeeff`](https://github.com/pithy-sh/pithy/commit/aaaeeffce8e921e2dbf71e946768cffd1da6cace), [`bb65b40`](https://github.com/pithy-sh/pithy/commit/bb65b409a2c1fcdf262de7d39c00314ff135979c), [`dd224b1`](https://github.com/pithy-sh/pithy/commit/dd224b1aeffcb0bc9b0c105015acc5b460817d94), [`3c8ffb3`](https://github.com/pithy-sh/pithy/commit/3c8ffb30480595354e83447c8dda2e2e9611f4a1), [`0ee382b`](https://github.com/pithy-sh/pithy/commit/0ee382b9c6eafbbe42f79fd9ac225ed11bbfb03f), [`0ee382b`](https://github.com/pithy-sh/pithy/commit/0ee382b9c6eafbbe42f79fd9ac225ed11bbfb03f), [`fcb9502`](https://github.com/pithy-sh/pithy/commit/fcb950247371ca44c978b600d5bc1bdbd72b93b9), [`1f6afb8`](https://github.com/pithy-sh/pithy/commit/1f6afb89661b03639018c6854616d8a26931d24b), [`c645d19`](https://github.com/pithy-sh/pithy/commit/c645d190022da1bde420d1f03c30bbd98f007234), [`c58405e`](https://github.com/pithy-sh/pithy/commit/c58405ef35bf57cbd0ddf70c5f8651bba90d6b4f), [`0ce4cea`](https://github.com/pithy-sh/pithy/commit/0ce4cea8e8995dc5fe38601fda130a65e84b95b0), [`67d2cc4`](https://github.com/pithy-sh/pithy/commit/67d2cc4633f0fd66e328092e2aabce1dead48713), [`5668f08`](https://github.com/pithy-sh/pithy/commit/5668f0874a8df0fa9ad8477f3e1b48b46c181054), [`a4ab423`](https://github.com/pithy-sh/pithy/commit/a4ab423f07fd8d77061930c602444d5e9562d208), [`6f31178`](https://github.com/pithy-sh/pithy/commit/6f311786f8e2784d4fae7d95c9070e16e37e48c5), [`288848e`](https://github.com/pithy-sh/pithy/commit/288848e849f2aadf1f9444b3db03d94b781a0e1b), [`d74ce14`](https://github.com/pithy-sh/pithy/commit/d74ce140f5c19848eb7415d6b6ee86815107f83c), [`14ea4eb`](https://github.com/pithy-sh/pithy/commit/14ea4ebc48d29c0ee4bce102998afdadba39458f), [`af1871b`](https://github.com/pithy-sh/pithy/commit/af1871b7e467d4e69e287038deaa0023e9c94ac3), [`e92a9a0`](https://github.com/pithy-sh/pithy/commit/e92a9a0d3658745909e36d7d4c42a53716351653), [`535755a`](https://github.com/pithy-sh/pithy/commit/535755a799a16e290b745eb18cf50aba6113bbbe), [`a9fe34f`](https://github.com/pithy-sh/pithy/commit/a9fe34f7d3a1ec4bb881de3604b0f37d7ebcf982), [`f238b0a`](https://github.com/pithy-sh/pithy/commit/f238b0a63d16608bf203ffc763f800f29d535a80), [`b22db91`](https://github.com/pithy-sh/pithy/commit/b22db91d2dcd39b4c95bd53f082c98e5df952fff), [`0ad7c74`](https://github.com/pithy-sh/pithy/commit/0ad7c744a8898824e1dc9de075afec7dd81f079a), [`4b57172`](https://github.com/pithy-sh/pithy/commit/4b57172c27bf872d751f1bbe48eff412aedb9c02), [`2811006`](https://github.com/pithy-sh/pithy/commit/2811006b836a63d56002e0858ec6db697698807e), [`d42946d`](https://github.com/pithy-sh/pithy/commit/d42946d4ad2c6b78240fb99f29fb85dc5ff30ae2), [`309a384`](https://github.com/pithy-sh/pithy/commit/309a38476c57f4d33e01f67cc08f06436bf292e2), [`5dc508a`](https://github.com/pithy-sh/pithy/commit/5dc508a20d19c6e03beca35b799df8df9e772252), [`241ce03`](https://github.com/pithy-sh/pithy/commit/241ce0371d16cd9883ac7fdb7badc04247ca3a04), [`fdba68c`](https://github.com/pithy-sh/pithy/commit/fdba68c1daffe094d566b0f37ba305ca2f715f85), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`e5b8a60`](https://github.com/pithy-sh/pithy/commit/e5b8a6072612d8e0a331833c0bc6e2b7c86b9ce4), [`3133990`](https://github.com/pithy-sh/pithy/commit/3133990da6dda8af5f2d0dffc34fa919ff3564c5), [`16163db`](https://github.com/pithy-sh/pithy/commit/16163dbc7ef1e4a2f01410edc94253f406fcd503), [`14ea4eb`](https://github.com/pithy-sh/pithy/commit/14ea4ebc48d29c0ee4bce102998afdadba39458f), [`5d69fb5`](https://github.com/pithy-sh/pithy/commit/5d69fb57c06d6a8d28a2bce43ccc3cf6e0c04097), [`d60788a`](https://github.com/pithy-sh/pithy/commit/d60788ac98e4317368156bdac438cebd621788a2), [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6), [`16163db`](https://github.com/pithy-sh/pithy/commit/16163dbc7ef1e4a2f01410edc94253f406fcd503), [`1e8c8c7`](https://github.com/pithy-sh/pithy/commit/1e8c8c7f80ca5f3b96ad48c859c90ac264c6c3f3), [`0ff0cd5`](https://github.com/pithy-sh/pithy/commit/0ff0cd54cb926a015b3bac7383976a36729788d4), [`532e438`](https://github.com/pithy-sh/pithy/commit/532e4381fe863d723734cb16841411d5d7541c52), [`128f0d3`](https://github.com/pithy-sh/pithy/commit/128f0d32907cbcc3856c38dc4b2d590e1423b156), [`96e5f51`](https://github.com/pithy-sh/pithy/commit/96e5f5120fd496665bb1019d8465183ae9e02e5a), [`24ae9cd`](https://github.com/pithy-sh/pithy/commit/24ae9cd339894399b424506902bcf7076ff6530b), [`9b5f242`](https://github.com/pithy-sh/pithy/commit/9b5f242a1e522feb1f7c04d7357bcdbc590bce9d), [`b84ec9e`](https://github.com/pithy-sh/pithy/commit/b84ec9ec2b785d4756067f6fdc8c4780bf978e1e), [`0bb29e2`](https://github.com/pithy-sh/pithy/commit/0bb29e26617e3003ea1229415b623e0bb658f205), [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6), [`20c4f6c`](https://github.com/pithy-sh/pithy/commit/20c4f6c55b628318a700840ca9584b433eeaca3d), [`3c011eb`](https://github.com/pithy-sh/pithy/commit/3c011eba0febe0f9c2a179388e48905beae17e1e), [`3a65e71`](https://github.com/pithy-sh/pithy/commit/3a65e71641d23d34a73d0b73128c7c02f0e65410), [`6f31178`](https://github.com/pithy-sh/pithy/commit/6f311786f8e2784d4fae7d95c9070e16e37e48c5), [`324d771`](https://github.com/pithy-sh/pithy/commit/324d771a67866cf6ecc9aee82c36fd5d31512a60), [`3a65e71`](https://github.com/pithy-sh/pithy/commit/3a65e71641d23d34a73d0b73128c7c02f0e65410)]:
  - @pithy-sh/cloudflare@0.1.0
  - @pithy-sh/core@0.1.0
  - @pithy-sh/secrets@0.1.0
  - @pithy-sh/ui-react@0.1.0
  - @pithy-sh/turnstile@0.1.0
  - @pithy-sh/email@0.1.0
