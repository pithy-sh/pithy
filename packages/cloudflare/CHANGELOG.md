# @pithy-sh/cloudflare

## 0.13.1

### Patch Changes

- Updated dependencies [[`86230c2`](https://github.com/pithy-sh/pithy/commit/86230c27294dc312849fd45935327ffb97e186db), [`f9f6d68`](https://github.com/pithy-sh/pithy/commit/f9f6d6834948e161af952ff34fbda2dfa4ad2caf)]:
  - @pithy-sh/core@0.30.0

## 0.13.0

### Minor Changes

- [#1098](https://github.com/pithy-sh/pithy/pull/1098) [`58b2a2e`](https://github.com/pithy-sh/pithy/commit/58b2a2e8d4fa0cf0211fcd5fff9f67e67e637463) Thanks [@kingmesal](https://github.com/kingmesal)! - Declare a Zod object, and `pithy lakehouse sync` builds the Iceberg table, the stream and the sink behind it. `c.var.lakehouse` gives typed writes and typed queries.

- [#1108](https://github.com/pithy-sh/pithy/pull/1108) [`6129ec7`](https://github.com/pithy-sh/pithy/commit/6129ec7ab4bb4d3c85eda1e0b8c7fdc7f1205664) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy dev` runs your lakehouse tables on DuckDB locally, `pithy lakehouse materialize` and `pithy lakehouse delete` run rollups and deletes from the CLI, and `--lakehouse` gives a feature environment the real thing. Saved queries run locally too, held to the same guards, and the local store answers `EXPLAIN FORMAT JSON` with an approximate estimate. A feature bucket aborts incomplete uploads after a day, once R2 runs its rule, and `pithy feature destroy` tears down the rest and names a bucket a sink's leftover upload keeps, rather than reporting it deleted. Running it again then deletes the bucket.

### Patch Changes

- Updated dependencies [[`35a2f5d`](https://github.com/pithy-sh/pithy/commit/35a2f5dabe6a1280ac6a17577155bafe6983fc87), [`58b2a2e`](https://github.com/pithy-sh/pithy/commit/58b2a2e8d4fa0cf0211fcd5fff9f67e67e637463), [`6129ec7`](https://github.com/pithy-sh/pithy/commit/6129ec7ab4bb4d3c85eda1e0b8c7fdc7f1205664), [`57c5d31`](https://github.com/pithy-sh/pithy/commit/57c5d3164f9b64ae67968ee67ceed2f1cdfbcd5b), [`2ab1d46`](https://github.com/pithy-sh/pithy/commit/2ab1d46c415c5ef10c2b0406424de5dc56b38fe1)]:
  - @pithy-sh/core@0.29.0

## 0.12.0

### Minor Changes

- [#1074](https://github.com/pithy-sh/pithy/pull/1074) [`615f790`](https://github.com/pithy-sh/pithy/commit/615f7904d08e30e0b4c11d195ac81191d14254b9) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker loads each capability's routes, schemas and messages on the first request that needs them, not at startup, so it starts in a fraction of the CPU and stays well inside Cloudflare's startup limit. A capability built outside the kit hands core a loader for its routes; see the capability guide.

### Patch Changes

- Updated dependencies [[`615f790`](https://github.com/pithy-sh/pithy/commit/615f7904d08e30e0b4c11d195ac81191d14254b9), [`0520147`](https://github.com/pithy-sh/pithy/commit/05201479b4e0201f8b68d6333e41e0a96d526d5b)]:
  - @pithy-sh/core@0.28.0

## 0.11.1

### Patch Changes

- Updated dependencies [[`eb4e770`](https://github.com/pithy-sh/pithy/commit/eb4e770abd44b560388981e025e773b840597e7b), [`74567f8`](https://github.com/pithy-sh/pithy/commit/74567f80ddd562412af53ec1910deb9200f06235), [`29cccdf`](https://github.com/pithy-sh/pithy/commit/29cccdfa2f85a55d6216616c548069e1fb5bf708), [`d6293f6`](https://github.com/pithy-sh/pithy/commit/d6293f63802dc0414abcde48bff62bc36f41bc7c)]:
  - @pithy-sh/core@0.27.0

## 0.11.0

### Minor Changes

- [#1054](https://github.com/pithy-sh/pithy/pull/1054) [`334ffe3`](https://github.com/pithy-sh/pithy/commit/334ffe39d4f28c12d6c80b40327df60f46011e50) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy deploy` gets through a Worker's first deploy even when Cloudflare is slow to show the new Worker, and skips an app Worker whose built bundle and config are already live.

### Patch Changes

- Updated dependencies [[`334ffe3`](https://github.com/pithy-sh/pithy/commit/334ffe39d4f28c12d6c80b40327df60f46011e50)]:
  - @pithy-sh/core@0.26.0

## 0.10.8

### Patch Changes

- Updated dependencies [[`928aeb1`](https://github.com/pithy-sh/pithy/commit/928aeb17d5eafba2751b902bdc6abad416cfe56e), [`0d3be61`](https://github.com/pithy-sh/pithy/commit/0d3be612809df0f37e3f40428a9aa89e2326fa73)]:
  - @pithy-sh/core@0.25.0

## 0.10.7

### Patch Changes

- Updated dependencies [[`5e09159`](https://github.com/pithy-sh/pithy/commit/5e09159dd34e845573a4f555afdb4f5f01443c86)]:
  - @pithy-sh/core@0.24.0

## 0.10.6

### Patch Changes

- Updated dependencies [[`6889209`](https://github.com/pithy-sh/pithy/commit/6889209c48ef9df9e1511432fe1b070d98f57af7), [`197657e`](https://github.com/pithy-sh/pithy/commit/197657e0bf1f60f656291c6f03e70991bcc90838)]:
  - @pithy-sh/core@0.23.0

## 0.10.5

### Patch Changes

- Updated dependencies [[`f981136`](https://github.com/pithy-sh/pithy/commit/f98113667b52e62adb3c87fb9afc0da20dc00719), [`684b598`](https://github.com/pithy-sh/pithy/commit/684b5988cf7f067907ca917b0aa3a160201b19cd), [`358f6c4`](https://github.com/pithy-sh/pithy/commit/358f6c425d916a3976a6dd909f930d2bbd17ec88)]:
  - @pithy-sh/core@0.22.0

## 0.10.4

### Patch Changes

- Updated dependencies [[`dfb0986`](https://github.com/pithy-sh/pithy/commit/dfb09868bc6650779ed618f6a0837e92134de907), [`5504976`](https://github.com/pithy-sh/pithy/commit/5504976482aeaea000fa212524f0353a27310da1), [`95d7e43`](https://github.com/pithy-sh/pithy/commit/95d7e43fc18408e915e57d3f7512b0d7af56abe4)]:
  - @pithy-sh/core@0.21.0

## 0.10.3

### Patch Changes

- Updated dependencies [[`9890353`](https://github.com/pithy-sh/pithy/commit/98903531e255a9a5050d8a74983f9c6fd07c2791), [`8193d4f`](https://github.com/pithy-sh/pithy/commit/8193d4f7a5ef0d5294f7b639f0d289dcd35dc050)]:
  - @pithy-sh/core@0.20.0

## 0.10.2

### Patch Changes

- Updated dependencies [[`bc72a45`](https://github.com/pithy-sh/pithy/commit/bc72a45f5ea7119daa21b8d27aa15fbc454d23a3), [`f48bc27`](https://github.com/pithy-sh/pithy/commit/f48bc27b3c00462a0dbd0b071fbe088e5ff38381)]:
  - @pithy-sh/core@0.19.0

## 0.10.1

### Patch Changes

- Updated dependencies [[`ba1da3c`](https://github.com/pithy-sh/pithy/commit/ba1da3c323707f52d04831399685167df4be61ab), [`c286341`](https://github.com/pithy-sh/pithy/commit/c28634177e572427971b44afde974c5ebdb27ac1), [`7225148`](https://github.com/pithy-sh/pithy/commit/72251485c7be6669f3eabd96882d9ad75ebc17e3)]:
  - @pithy-sh/core@0.18.0

## 0.10.0

### Minor Changes

- [#920](https://github.com/pithy-sh/pithy/pull/920) [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7) Thanks [@kingmesal](https://github.com/kingmesal)! - Support replies come from the inbox the customer wrote to, under the name of the person who answered.

- [#920](https://github.com/pithy-sh/pithy/pull/920) [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy support provision` routes each environment's inbound support address to its Worker by itself, finding the zone from the address.

### Patch Changes

- Updated dependencies [[`d76c6c7`](https://github.com/pithy-sh/pithy/commit/d76c6c707813f114ffd6b51b7283401cfcfd3d85), [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7), [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7), [`46fa66b`](https://github.com/pithy-sh/pithy/commit/46fa66bebccd5992912f37a55e24b61e6b88923a)]:
  - @pithy-sh/core@0.17.0

## 0.9.2

### Patch Changes

- [#916](https://github.com/pithy-sh/pithy/pull/916) [`af0c2d6`](https://github.com/pithy-sh/pithy/commit/af0c2d6b6756471612ae8b4c9ee992299f12102e) Thanks [@kingmesal](https://github.com/kingmesal)! - A null the CLI writes to a deployed database is stored as a null, not an empty string.
- Updated dependencies [[`af0c2d6`](https://github.com/pithy-sh/pithy/commit/af0c2d6b6756471612ae8b4c9ee992299f12102e)]:
  - @pithy-sh/core@0.16.1

## 0.9.1

### Patch Changes

- [#914](https://github.com/pithy-sh/pithy/pull/914) [`bdc24ee`](https://github.com/pithy-sh/pithy/commit/bdc24ee06d0612d44ddd568c4271cc1e0787f1eb) Thanks [@kingmesal](https://github.com/kingmesal)! - A bucket or KV namespace your own app declares now gets its permission on the CI token and the sign-in, so `pithy provision` can create it.

## 0.9.0

### Minor Changes

- [#910](https://github.com/pithy-sh/pithy/pull/910) [`6a5d5ef`](https://github.com/pithy-sh/pithy/commit/6a5d5ef729b693894e8cc09e298439364bb15cd9) Thanks [@kingmesal](https://github.com/kingmesal)! - The media and turnstile analytics reads name the permission their token is missing, so a dashboard can say which grant to add.

### Patch Changes

- Updated dependencies [[`6a5d5ef`](https://github.com/pithy-sh/pithy/commit/6a5d5ef729b693894e8cc09e298439364bb15cd9)]:
  - @pithy-sh/core@0.16.0

## 0.8.1

### Patch Changes

- Updated dependencies [[`95122de`](https://github.com/pithy-sh/pithy/commit/95122dee96200ae3c01dffa2d6959be63efe01a1)]:
  - @pithy-sh/core@0.15.0

## 0.8.0

### Minor Changes

- [#854](https://github.com/pithy-sh/pithy/pull/854) [`aa818f4`](https://github.com/pithy-sh/pithy/commit/aa818f4aac8ef6df09a074ff14b7dfc839606694) Thanks [@kingmesal](https://github.com/kingmesal)! - Your audit trail is now tamper-evident: every event is chained to the one before it and checkpointed outside the database, and an export verifies offline with `pithy audit verify`.

### Patch Changes

- [#868](https://github.com/pithy-sh/pithy/pull/868) [`4308d78`](https://github.com/pithy-sh/pithy/commit/4308d78535533b02f25847f5fb46d1b84968605a) Thanks [@kingmesal](https://github.com/kingmesal)! - The credential helper now takes an API key as documented, and the artifacts docs state, from a live test, what revoking every token reaches. Revoking one token through the control plane that the kit minted and that is already revoked or expired now answers `revoked: 0` rather than a 404.

- [#888](https://github.com/pithy-sh/pithy/pull/888) [`acc2f74`](https://github.com/pithy-sh/pithy/commit/acc2f74bdb160ff16ed0edf0bfa1143893bd5f1a) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy vector provision` waits up to ten minutes for a metadata index to go live, not five, and a metadata index create that was retried after Cloudflare applied it no longer fails as a duplicate.
- Updated dependencies [[`a0330f0`](https://github.com/pithy-sh/pithy/commit/a0330f072bba28704301326f0b605e76a2fe6278), [`aa818f4`](https://github.com/pithy-sh/pithy/commit/aa818f4aac8ef6df09a074ff14b7dfc839606694), [`0eb6eab`](https://github.com/pithy-sh/pithy/commit/0eb6eab0df433d420cd95e0d27f0be4a6ec7c582), [`24b1744`](https://github.com/pithy-sh/pithy/commit/24b17441d5dc9e75e123bf2da631aa8e657f1e0e), [`b0bccd8`](https://github.com/pithy-sh/pithy/commit/b0bccd8fbfae8cc5750013341bc102f99afc57fa), [`7a1664c`](https://github.com/pithy-sh/pithy/commit/7a1664c445e6f84fc5ab55c1b30c8ec2e73fe426), [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45), [`204b5d5`](https://github.com/pithy-sh/pithy/commit/204b5d5a8f7a901a65a83eaecc6303196709fcdc), [`f04d818`](https://github.com/pithy-sh/pithy/commit/f04d818b2e498ddfc1b44eac707c51e7044634fb), [`df62262`](https://github.com/pithy-sh/pithy/commit/df622624dac2ad6b004b9e0d429ff1e701db3902), [`feb73e7`](https://github.com/pithy-sh/pithy/commit/feb73e7a55abe40485a689b5904430821e56f0c3), [`26bf2fe`](https://github.com/pithy-sh/pithy/commit/26bf2fed4e26b6c76d60f6c506c41e64ecbf6e0b), [`3a456ed`](https://github.com/pithy-sh/pithy/commit/3a456ed706627141ccfe270da09bcea0299e724d), [`2ca1808`](https://github.com/pithy-sh/pithy/commit/2ca18087e6ceba9cd4cc922df79559f4643f139e), [`97f7306`](https://github.com/pithy-sh/pithy/commit/97f73068fe9db8f2507590ac7c4fe7ef6b9dd16d), [`a51af92`](https://github.com/pithy-sh/pithy/commit/a51af92658b7dd8e3d2c6ef503d1647118240c78), [`13f8764`](https://github.com/pithy-sh/pithy/commit/13f876492403babf162d46207503832d4f61fb59), [`8c0081b`](https://github.com/pithy-sh/pithy/commit/8c0081be974673196052fadc7de1b455bb1bb523), [`6521c97`](https://github.com/pithy-sh/pithy/commit/6521c97975d328dd2fd023e0a378e934348ea4ce), [`3bf6b34`](https://github.com/pithy-sh/pithy/commit/3bf6b3483ee1f6cbf1b8e9cd96f57a557b336ca1), [`10eb7b1`](https://github.com/pithy-sh/pithy/commit/10eb7b1d5e1c61efbce076a31abd3f77021d59a7), [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45), [`1fcd6fb`](https://github.com/pithy-sh/pithy/commit/1fcd6fbae42500854f325c230ae5ea5c71813728)]:
  - @pithy-sh/core@0.14.0

## 0.7.1

### Patch Changes

- Updated dependencies [[`b9d0453`](https://github.com/pithy-sh/pithy/commit/b9d0453e25c61d80eece0d8a08ac9d25c8bbadea), [`4ea8960`](https://github.com/pithy-sh/pithy/commit/4ea8960e54418748aea3ac5864ec61c7573ce4a3), [`afe98cc`](https://github.com/pithy-sh/pithy/commit/afe98cc0686356fe7b5267cbc39ca452df0242b6), [`b576f58`](https://github.com/pithy-sh/pithy/commit/b576f58fcda3962faeae75ec04ec37f8c1947f41)]:
  - @pithy-sh/core@0.13.0

## 0.7.0

### Minor Changes

- [#803](https://github.com/pithy-sh/pithy/pull/803) [`fc57559`](https://github.com/pithy-sh/pithy/commit/fc5755924da66f7b01c818084d21ff91ae10602c) Thanks [@kingmesal](https://github.com/kingmesal)! - Mark a field `pii`, `phi`, `secret`, or `pci` and it can no longer reach a log, an audit record, or an error detail — the call stops compiling, and `redact` gives you the masked view instead. Declare your classes with `pithy privacy enable` and `console` closes, deploys refuse to ship past it, and your control plane reports exactly which schemas and fields hold what — derived from the running code, so unmarking a field is a change leadership can see. `pithy privacy scan` suggests what to mark. It never decides for you.

### Patch Changes

- Updated dependencies [[`69b84a8`](https://github.com/pithy-sh/pithy/commit/69b84a8d9b9016969ff317825e398a739fb525c3), [`2ec361e`](https://github.com/pithy-sh/pithy/commit/2ec361e9ab36d3f9a2907e0d5ca14d78914e3d3b), [`fc57559`](https://github.com/pithy-sh/pithy/commit/fc5755924da66f7b01c818084d21ff91ae10602c)]:
  - @pithy-sh/core@0.12.0

## 0.6.0

### Minor Changes

- [#790](https://github.com/pithy-sh/pithy/pull/790) [`27d8d53`](https://github.com/pithy-sh/pithy/commit/27d8d5376b755f91496df325815f3239716e4de7) Thanks [@kingmesal](https://github.com/kingmesal)! - An app gives its own customers real git repositories, backed by Cloudflare Artifacts — owned by a person or an organization, read in the Worker or cloned over the wire, with short-lived tokens the kit mints against a grant you control.

- [#770](https://github.com/pithy-sh/pithy/pull/770) [`dcb2d74`](https://github.com/pithy-sh/pithy/commit/dcb2d74b58a0ec7a6ca706b2608839d10d686862) Thanks [@kingmesal](https://github.com/kingmesal)! - Media assets and stored objects now carry an owner, an organization and a visibility — private, organization or public — so a file is seen only by the people it is meant for, private media is delivered through signed URLs, usage rolls up per user or per team, duplicate detection stays inside the tenant, and an erasure reaches a subject's files. **Breaking:** existing media records become private and system-owned; the `kv` media record store is removed; storage's `defaultVisibility` is now `visibility.default`, and a config still naming the old key is refused; and a public file read from outside its organization, or anonymously, no longer names its `ownerId`.
  
  Security: Four exposures, all live before this. Media's own routes checked only that a caller was signed in, so any user of an application could list, read and delete every other user's media in every organization, and every media delivery URL worked for anyone who held it. Duplicate detection was account-wide with no scope at all, so one tenant could ask whether another held a given file and a near-duplicate scan compared across every tenant's images. No read could be organization-scoped, so a per-user total summed across organizations and disclosed — by a figure that would not reconcile — that a user held an account in another organization. And nothing owned a media record, so a purge or a data-subject export could not enumerate a subject's files: an erasure would report success and leave them behind.

- [#774](https://github.com/pithy-sh/pithy/pull/774) [`6978c6d`](https://github.com/pithy-sh/pithy/commit/6978c6d10dc231a6f0b9fe114902433bc209f031) Thanks [@kingmesal](https://github.com/kingmesal)! - Media now reports what was actually served — images delivered and minutes of video watched, per asset — read from Cloudflare's own analytics and joined to the assets you already have. A deployed application now holds one Cloudflare API token, `runtime`, minted with exactly what its capabilities call. **Breaking:** the secrets manager's own token and media's hand-made Images and Stream token are replaced by it; mint `runtime`, deploy, then revoke the old ones.
  
  Security: No exposure is fixed, and one is widened. A deployed application holds one minted token in place of two or three, one of which an operator built by hand with whatever permissions they picked, and its R2 bundles no longer carry the bootstrap token. That is fewer credentials, not less privilege per Worker: `runtime` is the union of every composed capability's `runtimePermissions`, and every Worker it is bound into holds all of it. With secrets composed, the internet-facing app Worker and the media host now hold Secrets Store Write over the account's flat store, production's master key included; before, only the manager did. The owner accepted that design. `docs/TOKENS.md` states it. A feature's Workers bind no runtime token, so branch code never holds it.

- [#767](https://github.com/pithy-sh/pithy/pull/767) [`1f6517f`](https://github.com/pithy-sh/pithy/commit/1f6517f82c431a61edbe05c46ebb2397fd529dd6) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy token forget` drops a minted token's local copy once CI has it, leaving the token live.

- [#775](https://github.com/pithy-sh/pithy/pull/775) [`1fd60e4`](https://github.com/pithy-sh/pithy/commit/1fd60e43b8dc6947e1e12551981924725894f303) Thanks [@kingmesal](https://github.com/kingmesal)! - Turnstile is now readable over the control plane: which widget guards which environment, whether it is a real one or a test key, and how challenges are going.

- [#779](https://github.com/pithy-sh/pithy/pull/779) [`30c0c5a`](https://github.com/pithy-sh/pithy/commit/30c0c5ab52e89c535f4dd92d64a66320850480b8) Thanks [@kingmesal](https://github.com/kingmesal)! - An app declares the Cloudflare bindings it needs — Hyperdrive, Browser Rendering, Images, Analytics Engine, Queues and more — and the kit writes them, provisions what it owns, and carries them into every environment, features included.
  
  Security: `pithy feature destroy` runs headlessly in CI against a branch anyone can push, and its manifest is repository content. Each entry is trusted for its name alone: the id deleted is the account's answer for that name, so a crafted entry cannot reach production's queue, database or namespace by id.

### Patch Changes

- Updated dependencies [[`27d8d53`](https://github.com/pithy-sh/pithy/commit/27d8d5376b755f91496df325815f3239716e4de7), [`68bc375`](https://github.com/pithy-sh/pithy/commit/68bc3754d340acfd495fb8bd28466c27fd5ed1ba), [`5a8fc16`](https://github.com/pithy-sh/pithy/commit/5a8fc166fdfdc0c8a7b157a9b7f76fab2fcee7e6), [`dcb2d74`](https://github.com/pithy-sh/pithy/commit/dcb2d74b58a0ec7a6ca706b2608839d10d686862), [`f0a13c6`](https://github.com/pithy-sh/pithy/commit/f0a13c65956bf8f58e91c7751362bbcd5c57db04), [`6978c6d`](https://github.com/pithy-sh/pithy/commit/6978c6d10dc231a6f0b9fe114902433bc209f031), [`8b9c185`](https://github.com/pithy-sh/pithy/commit/8b9c185a6a9ca6f4a0cbfcdb89632cd0091fc65e), [`1c9c17d`](https://github.com/pithy-sh/pithy/commit/1c9c17d41cb1661cb86b5ad392bad70f5d786caf), [`fc5ccac`](https://github.com/pithy-sh/pithy/commit/fc5ccac1e8d19689216c8b97db9624bd0e5b6203), [`ae158a1`](https://github.com/pithy-sh/pithy/commit/ae158a1e3103577de9f9e3fb55d7727b4851ef54), [`61a99b9`](https://github.com/pithy-sh/pithy/commit/61a99b9457abaf150a4b0603b1ce597d1a72f489), [`e75c46c`](https://github.com/pithy-sh/pithy/commit/e75c46c5cea94b8f9175a68b5027324ba89a8155), [`1f6517f`](https://github.com/pithy-sh/pithy/commit/1f6517f82c431a61edbe05c46ebb2397fd529dd6), [`1fd60e4`](https://github.com/pithy-sh/pithy/commit/1fd60e43b8dc6947e1e12551981924725894f303), [`30c0c5a`](https://github.com/pithy-sh/pithy/commit/30c0c5ab52e89c535f4dd92d64a66320850480b8), [`e79ccba`](https://github.com/pithy-sh/pithy/commit/e79ccbab8a85dc3b51d0ffd13a082563aa548c9b)]:
  - @pithy-sh/core@0.11.0

## 0.5.0

### Minor Changes

- [#761](https://github.com/pithy-sh/pithy/pull/761) [`9ccb06d`](https://github.com/pithy-sh/pithy/commit/9ccb06d2ccb546ead2cc386dc6d9b5e7bec6a159) Thanks [@kingmesal](https://github.com/kingmesal)! - Sign in to Cloudflare in your browser and Pithy mints its own credentials — scoped to exactly the capabilities your project composes, bound to the directory you ran it in, and recorded against you rather than a token's name.
  
  Security: The bootstrap token is over-privileged by construction: the delegation rule forces it to hold the union of every permission it will ever mint, so an adopter's first act is creating the most powerful credential they will ever hold — thirty-five permission groups in this project — by hand, from a documentation table, before they know which of it they need. A session scoped to the capabilities a project actually composes, minting narrow tokens from there, removes that credential from the setup path entirely.

### Patch Changes

- [#714](https://github.com/pithy-sh/pithy/pull/714) [`2bcc71a`](https://github.com/pithy-sh/pithy/commit/2bcc71a229e96536a734e9db12ea901d58abbbc4) Thanks [@kingmesal](https://github.com/kingmesal)! - The kit is built and tested on Bun 1.4.2. Running Pithy under Bun now takes 1.4 or later; Node is unchanged.
  
  An import that will not resolve now gets one remedy from every surface — `pithy.config.ts`, a capability loader, and the vite plugin alike — and is told to install only when installing can help. A bare import of an installed package with no entry there — an `exports` map with no `"."`, or none an import can use — is told so, by the package's name, rather than to install it. One whose `package.json` names an entry that is not on disk is told the package is unbuilt or its install is broken, and to rebuild or reinstall that package. So is a deep import its `exports` pattern maps to a file that is not there — every deep import of an unbuilt `@pithy-sh/*` package — shown as it was written on every runtime, never as a `dist` path; a mistyped path that only matches the pattern in a built package is told to correct the import. A package whose code contradicts its `"type"` is named as the package that will not load, rather than the config being told it threw or does not parse. The vite plugin reads Vite's own wording for both, so a config importing `@pithy-sh/core` or an unbuilt package is no longer told the config threw. `@pithy-sh/core/src/error/unresolved` is the one classifier (`unresolvedImport`, `packageLoadFailure`, `nodeModulesProbe`, `packageEntryProbe`, `exportedTarget`, `importingPackage`); `packageEntryProbe` now answers the package's manifest and what is on disk beside it, rather than a declared entry, and `@pithy-sh/core/src/naming/packageName` the one `packageOf`. `unresolvedKind` and `unresolvedSpecifier` are gone from `@pithy-sh/core/src/error/cause`, and `importingPackage` moved to `unresolved`.
  
  Workers AI runs again from outside a Worker. `runModel` posts to `/ai/run/@cf/...` with the model's slashes intact, and refuses a malformed model name before sending anything. A D1 query over REST is sent once and never retried, so a slow `CREATE TABLE` no longer fails as `table already exists`. The CLI hands wrangler the Worker's directory as `--cwd`, so `pithy deploy` works in a project that runs wrangler through `npx`.
  
  An at-rest rotation whose first read-back misses waits and tries again, instead of failing. On Cloudflare a `WorkflowStep` is an RPC stub, and `classifiedSteps().sleep` asked it for a method named `call`. It calls the step's own `sleep` now. Support classification calls the AI binding the same way. `pithy vector provision` waits up to five minutes for a metadata index, and calls it live only after three reads in a row list it under its own name and type. Ten seconds and one read were not enough: Vectorize took 97s on one run and more than 120s on the next.

- [#716](https://github.com/pithy-sh/pithy/pull/716) [`add483b`](https://github.com/pithy-sh/pithy/commit/add483bca549b18ff370f69c7b4308e4fd725727) Thanks [@kingmesal](https://github.com/kingmesal)! - Every command an error or a report names now runs as written, and every `provision --json` ends in one outcome.
  
  One builder, checked against the CLI's own command catalog, spells every `pithy` command an error, a report or a `fix` names: it names the Worker by its `apps/` directory, carries `--with-prerequisites` and the `--set` an option with no default needs, keeps the flags and values a rerun was given — `--json` included, and a caller's value shell-quoted exactly as it was passed, never refused as a placeholder — and never hands over a destructive or production command as a `fix` — that is said as a person's decision instead. A project with no Worker is told to create one first rather than handed a `pithy add` it would refuse.
  
  `pithy secrets provision` provisions every environment, production included, so it is never a `fix` either. `pithy doctor --json` gives `secretBindings.missing[].fix` as `null` for a value the kit composes, and `provision --json` carries `pendingSecretsRemedy` as that decision rather than as a command to run.
  
  `email`, `media`, `payments`, `storage`, `support` and `testers` `provision --json` now end in one outcome. A run that provisioned no environment writes only its error line, on stderr, and exits 3. Stdout is empty, where it used to carry a report. A run that went ahead writes only its report, and the report now carries `exitCode`. A script that read the report after an all-skipped run reads the error line instead.
- Updated dependencies [[`831e3f4`](https://github.com/pithy-sh/pithy/commit/831e3f4cf5e336094bf8f24ef74506bfda5f0282), [`2bcc71a`](https://github.com/pithy-sh/pithy/commit/2bcc71a229e96536a734e9db12ea901d58abbbc4), [`2a4e096`](https://github.com/pithy-sh/pithy/commit/2a4e0960fc4d6417f12de30a6b8fe6b7920d16c7), [`63dab50`](https://github.com/pithy-sh/pithy/commit/63dab50808d8a18a75bc281e4867e3c78b446bfb), [`c91dfae`](https://github.com/pithy-sh/pithy/commit/c91dfae2a3674835e5f222ac34f32d8976371fef), [`add483b`](https://github.com/pithy-sh/pithy/commit/add483bca549b18ff370f69c7b4308e4fd725727), [`c9606a3`](https://github.com/pithy-sh/pithy/commit/c9606a3bfbc2924a2530470e6676547ffabd8669)]:
  - @pithy-sh/core@0.10.0

## 0.4.2

### Patch Changes

- Updated dependencies [[`5a9588d`](https://github.com/pithy-sh/pithy/commit/5a9588db35a3c9bcb023f0065cec268238794f9a), [`53b2ec9`](https://github.com/pithy-sh/pithy/commit/53b2ec9cd66f7c54d7d3df82d18c9d41d6cb70f1)]:
  - @pithy-sh/core@0.9.0

## 0.4.1

### Patch Changes

- Updated dependencies [[`b9c624f`](https://github.com/pithy-sh/pithy/commit/b9c624fa227f23dbc97545a03544ef1af5bba182)]:
  - @pithy-sh/core@0.8.0

## 0.4.0

### Minor Changes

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

## 0.3.1

### Patch Changes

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
- Updated dependencies [[`cca38dc`](https://github.com/pithy-sh/pithy/commit/cca38dc6f86fc734b1267689b2ef98654ee674f7)]:
  - @pithy-sh/core@0.7.4

## 0.3.0

### Minor Changes

- [#597](https://github.com/pithy-sh/pithy/pull/597) [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy feature destroy` finishes for a feature whose Workers call each other.
  
  Cloudflare refuses to delete a Worker another Worker still binds unless the delete is forced. Teardown deleted a
  feature's scripts in `apps/` order without forcing, so `apps/web` calling `apps/api` put the callee first: the
  delete was refused, nothing else was removed, the manifest was kept, and every re-run failed the same way.
  
  **Each script teardown deletes is now forced.** Every one is the feature's own and goes in the same pass. Deleting
  callers first was the alternative, and it needs a graph teardown does not have: a recorded script may belong to a
  Worker that has left the branch, Durable Object bindings reach siblings too, and two Workers can call each other.
  Forcing also removes the Durable Objects a feature Worker hosts, which are the feature's.
  
  `CloudflareWorkersManager.deleteWorker` takes `{ force }`. Without it, nothing changes for any other caller.

### Patch Changes

- Updated dependencies [[`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`32186ff`](https://github.com/pithy-sh/pithy/commit/32186ff9efe385665496f1ecafe315f4e248ae3a)]:
  - @pithy-sh/core@0.7.0

## 0.2.3

### Patch Changes

- [#576](https://github.com/pithy-sh/pithy/pull/576) [`7d9a7c4`](https://github.com/pithy-sh/pithy/commit/7d9a7c48e26dffd9d1062af0b743049b967e78e1) Thanks [@kingmesal](https://github.com/kingmesal)! - A release now publishes what it built.
  
  `release:local` never ran a build. It versioned the packages and published whatever `dist/` was lying in the checkout, so the 2026-09-14 release put twenty-two packages of weeks-old compiled code on npm under fresh version numbers — and `@pithy-sh/organization`, never built in that checkout at all, with no `dist/` and every deep import resolving to nothing.
  
  This is those twenty-two, republished from a build. Nothing in the source changed; the artifact did.
  
  The release builds now, after the bump and before the publish, and packs every tarball through the gate CI already ran. `packFaults` gains the one question a tarball can answer about how old its build is: the version compiled into `dist/version.generated.js` must be the version being published.
- Updated dependencies [[`7d9a7c4`](https://github.com/pithy-sh/pithy/commit/7d9a7c48e26dffd9d1062af0b743049b967e78e1)]:
  - @pithy-sh/core@0.6.1

## 0.2.2

### Patch Changes

- Updated dependencies [[`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2), [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2), [`afc4235`](https://github.com/pithy-sh/pithy/commit/afc4235968d9d6b31470a356da1a95936a6fe98c), [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2)]:
  - @pithy-sh/core@0.6.0

## 0.2.1

### Patch Changes

- Updated dependencies [[`0657549`](https://github.com/pithy-sh/pithy/commit/0657549d250a2f97c591d7ab1336f0e019d72831)]:
  - @pithy-sh/core@0.5.0

## 0.2.0

### Minor Changes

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

### Patch Changes

- [#544](https://github.com/pithy-sh/pithy/pull/544) [`3e55d2f`](https://github.com/pithy-sh/pithy/commit/3e55d2f467527c5f329b47e81c3d150c701feef9) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy deploy` deploys everything the project deploys, and re-uploads a kit Worker only when it changed.
  
  A capability that owns Workflows ships a Worker of its own, and nothing decided whether it needed redeploying — `deployWorker` resolved the template and shelled `wrangler deploy` unconditionally. That left an adopter's CI two bad options, and both were in use. Run `pithy <capability> provision` on every deploy and you re-upload an unchanged Worker, version the script hosting your durable jobs, and pay a full provisioning pass — buckets, namespaces, databases, secrets, Email Routing rules — on every push to main. Leave it out and the Worker goes stale silently: it has no request and no access to `pithy.config.ts`, so its configuration is stamped into its vars at provision time. Edit a theme, fix a translation, move a base URL, and `pithy deploy` ships it to your Worker while the kit's keeps sending the old one. Nothing fails, and `pithy doctor` does not catch it — the `Settings:` tier validates the project's own files against the capability's schema, never the deployed Worker.
  
  Over-deploying is wasteful and loud. Under-deploying is free and silent.
  
  Every kit Worker now carries `PITHY_DEPLOY_STAMP` — the deployed package version and a hash of the resolved config, written inside the config wrangler deploys, so the bundle and its stamp land in one operation and the stamp cannot claim a deploy that did not happen. Two inputs because they answer different questions: a kit upgrade moves the version, a theme edit moves only the hash, and the config half is the silent one. The hash sorts keys recursively before serializing and excludes the stamp var from its own input.
  
  **When in doubt, deploy.** No stamp, an unreadable stamp, no Worker, an unreachable account, a package whose version cannot be read — every one of them deploys, each with its own reason on the row. A false redeploy costs seconds; a false skip is silent, so the gate can never stop a deploy for a reason nobody can see. Worst case it degrades to the old behavior.
  
  The gate lives in the shared deploy path, so `pithy <capability> provision` inherits it with no flag — and on a first provision there is no stamp, so it deploys. `pithy deploy` now covers both sets by default, with `--apps`, `--kit` and `--force`, as two named steps so CI gets separate exit codes and a failure that says which half broke. Your Workers are never gated: your code is the thing that changed. There is no `--if-changed` in any spelling — a flag that can only ever be true is one somebody eventually leaves off believing it does something.
  
  **In `dev` the kit's Workers run locally under `pithy dev`, so `pithy deploy --env dev` ships your Workers and says so.** `domains` has no `dev` key by design, `pithy <capability> provision` excludes `dev` by refusal, and the Worker that would run there is materialized by `pithy dev` — so there is nothing to deploy and nothing to gate. Narrowing *to* the kit half in dev is refused rather than quietly doing nothing.
  
  Deploying is still not provisioning: `pithy deploy --kit` creates nothing. And a project whose `apps/<name>/pithy.config.ts` will not load now fails the run by name — its capabilities are invisible, so its Workers would silently not ship, which is the staleness this closes arriving one level up.
- Updated dependencies [[`caab3fa`](https://github.com/pithy-sh/pithy/commit/caab3fab1c08b7f4b8f515c03d7d58e08e4f7bae), [`3e55d2f`](https://github.com/pithy-sh/pithy/commit/3e55d2f467527c5f329b47e81c3d150c701feef9)]:
  - @pithy-sh/core@0.4.0

## 0.1.7

### Patch Changes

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
- Updated dependencies [[`231b726`](https://github.com/pithy-sh/pithy/commit/231b72603b284c139e00eab92a52af34a7e86bd3)]:
  - @pithy-sh/core@0.3.1

## 0.1.6

### Patch Changes

- [#531](https://github.com/pithy-sh/pithy/pull/531) [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy secrets create` asks a `json` secret one field at a time, instead of one blind blob.
  
  It prompted once, masked, for a whole JSON document — brackets and all, unseen, with no feedback until the last character and then `Secret 'payments-provider-credentials' is not valid JSON.` It landed hardest on the credentials nothing can mint: a payment rail's keys, an OAuth client secret, taken by a human from somebody else's console and entered once.
  
  On a terminal the registry entry's schema is now walked and each field asked for on its own, using that field's own `.describe()` as the question. Every field is masked, with no exceptions — these values arrive by paste, so masking costs an operator nothing they were going to use. What the answers assemble into goes through `validateSecretValue` like any other value: one parse gate, unmoved.
  
  Which blocks of a bundle get asked for is the capability's answer, not the CLI's guess. `PaymentsProviderCredentials` is five optional rail blocks and only `pithy.config.ts` knows which two are on, so `payments()` states it on the new `Capability.secretBranches` seam and the CLI reads it. One configured rail is named and asked for; several become a checkbox of exactly those; a rail that is off is never offered and never written. The keys happen to match the toggles one-for-one today, and matching them by name would have been right by luck.
  
  Piped input is untouched: one whole JSON document, byte for byte, because that is what CI and agents send. A schema the walk cannot render falls back to the single prompt — refusing to ask is fine, guessing a shape is not.
  
  Three things a per-field prompt has to get right, and it now does. **A field is asked for on its own line only once somebody has said it fits on one.** A masked prompt truncates a longer paste to a single line — the first if your terminal sends carriage returns, the last if it sends newlines, both measured against the real prompt under a real pty — and the surviving fragment satisfies `z.string().min(1)`, so the corrupt bundle passes validation and surfaces as a signature that never verifies. So every string field of every `json` secret now declares itself, `.meta({ multiline: true })` or `.meta({ multiline: false })`, and a repo-wide test fails any field in the kit that has not. Apple's and Google's private keys say they span lines; a secret with one among the blocks you configured is asked for as a single JSON document instead. **A field that has said nothing is treated exactly the same way** — in your own registry that is what keeps a value nobody classified out of a single-line prompt. A field marked single-line and handed a PEM anyway is refused at the prompt, by name. **An update says what it replaces every time**, not only when a checkbox renders: the value is sealed under a master key the CLI cannot read, so a block for a rail you switched off is dropped by the write — and the project down to one rail, which gets no checkbox, was the case that most needed telling. **And a failed field is named where an operator can read it** — on the problem line, not in `detail`, which reaches no surface at all.
  
  **`pithy secrets` asks two questions about your terminal, and keeps them apart.** *Is a document being piped to me* is stdin's answer and nobody else's — a pipe, a heredoc, a file, with `--json` or without, into a terminal or into a file, all read the same document the same way. *May a prompt be drawn* is stdout's and `--json`'s. One boolean for both is how a multiselect ended up behind a check on stdin alone, and how the first fix for that turned `--json` on a terminal, and any run with output redirected to a file, into a silent unmasked read of the operator's terminal for a credential. Both questions are now named separately, and the case with neither a document nor a way to ask refuses and says how to pipe one, rather than reading the terminal or waiting forever.
  
  `pithy doctor` also names a command that runs, once. A `cf-secrets-store` secret nothing can mint gets a `pithy secrets create` line, and for a **`global`** one that line no longer carries `--env` — a value identical in every environment cannot be narrowed to one, so `pithy secrets create <name> --env prod` was refused by the rule and the adopter got a second complaint instead of a value. That line is now printed **once for the Worker** rather than once per environment: it named every stanza short of the secret in three identical sentences, and an adopter following them in order could run exactly one before `Secret 'X' already exists.` And `pithy secrets provision` is named only for what it actually creates — the values the kit composes and the master key. A `bootstrap` secret of your own is read from its binding and composed by no step, so it gets the `create` line rather than a command that would create nothing for it ([#517](https://github.com/pithy-sh/pithy/issues/517)).
- Updated dependencies [[`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5)]:
  - @pithy-sh/core@0.3.0

## 0.1.5

### Patch Changes

- Updated dependencies [[`ac4db92`](https://github.com/pithy-sh/pithy/commit/ac4db92f6549c57c88b68d68eccaa552480ec437)]:
  - @pithy-sh/core@0.2.0

## 0.1.4

### Patch Changes

- [`1b3a116`](https://github.com/pithy-sh/pithy/commit/1b3a116e2f21d9c80fa1e494270205f7f8224c2c) Thanks [@kingmesal](https://github.com/kingmesal)! - Every distributed file carries its SPDX notice.
  
  The source stamper has always run on `src`. Nothing stamped what is built from it — tsdown drops a file's leading comment on emit, and `tsc --emitDeclarationOnly` drops one that is not attached to a declaration — so the `.js` and `.d.ts` an adopter actually opens carried no notice while every source file did. The tarballs have always shipped `LICENSE` and declared a license, so nothing was ever unlicensed; what was missing is the notice on the artifact.
  
  Both halves are stamped now, from **the package's own declared license**, through the same `buildHeader` that writes source. `@pithy-sh/audit` is `FSL-1.1-MIT`, so this is not a formality: a notice fixed at MIT would have put the wrong terms on its compiled output while its source read correctly.
  
  `bun run verify-published` refuses a tarball shipping a `dist` file without one.
  
  No code changed in this release for most of these packages — the bytes differ only by the two comment lines at the top of each built file.
- Updated dependencies [[`82bb9a0`](https://github.com/pithy-sh/pithy/commit/82bb9a0ce3a70ac0f66cc86d8b7bae64f9a3109e), [`509d921`](https://github.com/pithy-sh/pithy/commit/509d921580b6630d27a7534f29206e8e8a4d3678), [`1b3a116`](https://github.com/pithy-sh/pithy/commit/1b3a116e2f21d9c80fa1e494270205f7f8224c2c)]:
  - @pithy-sh/core@0.1.5

## 0.1.3

### Patch Changes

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
- Updated dependencies [[`9579441`](https://github.com/pithy-sh/pithy/commit/9579441c0cd49bb690f21451a8ec07460e1220d9), [`24d3245`](https://github.com/pithy-sh/pithy/commit/24d32459145ccedd8b2c3b6cf715646acdfdabaa), [`800abda`](https://github.com/pithy-sh/pithy/commit/800abdaae3ef4b584c3b0060642d49ebd098fa67), [`c8e45ba`](https://github.com/pithy-sh/pithy/commit/c8e45baeac30231559ba53dba4b7b9a4a10cd46a), [`8ed1f95`](https://github.com/pithy-sh/pithy/commit/8ed1f958925f6987a1cc357225631b56221d5621)]:
  - @pithy-sh/core@0.1.3

## 0.1.2

### Patch Changes

- [`b8673f3`](https://github.com/pithy-sh/pithy/commit/b8673f3a08377ecaff9f43aad600d6aae0660ef4) Thanks [@kingmesal](https://github.com/kingmesal)! - Every package installs from npm. Twenty of them did not.
  
  `0.1.0` and `0.1.1` published their dependencies on sibling packages as `workspace:*`. That is a Bun, pnpm and yarn convention, and **npm does not implement it** — measured both ways, `npm pack` leaves it verbatim from the package directory and from the repository root with `-w`. Changesets publishes through `npm publish`, so the range reached the registry unrewritten and no resolver could do anything with it. `bun add @pithy-sh/cli` failed before installing anything. Only `core` and `ui-react` worked, because they depend on no sibling.
  
  Internal dependencies now carry a concrete range, which Changesets already maintains across releases, and which still resolves to the workspace locally — a package's siblings link exactly as before.
  
  **Nothing in this repository could have caught it.** Every test here runs inside the workspace, where `workspace:*` resolves perfectly; the range is only wrong once it leaves. So the check moved to where the evidence is: `verify-published` now extracts the manifest from a real tarball rather than reading the one on disk, and fails on a workspace range in anything a consumer installs. A devDependency keeps it, because a consumer never installs one.
- Updated dependencies [[`b8673f3`](https://github.com/pithy-sh/pithy/commit/b8673f3a08377ecaff9f43aad600d6aae0660ef4)]:
  - @pithy-sh/core@0.1.2

## 0.1.1

### Patch Changes

- [`dfda7b2`](https://github.com/pithy-sh/pithy/commit/dfda7b25c897f3fe30ad7d498dde1216a25edc09) Thanks [@kingmesal](https://github.com/kingmesal)! - Released from CI, with provenance.
  
  Every package's first release was cut from a laptop, and a laptop has no OIDC identity to attest with — so `0.1.0` carries no provenance. This one is built and published by the release workflow over npm trusted publishing, so `npm audit signatures` can verify each tarball came from this repository, from `main`, from the workflow that claims it.
  
  No code changed. The difference is what an adopter can prove about what they installed.
- Updated dependencies [[`dfda7b2`](https://github.com/pithy-sh/pithy/commit/dfda7b25c897f3fe30ad7d498dde1216a25edc09)]:
  - @pithy-sh/core@0.1.1

## 0.1.0

### Minor Changes

- [`2337456`](https://github.com/pithy-sh/pithy/commit/2337456baed2faba0372d19d88489eb4ad80254b) Thanks [@kingmesal](https://github.com/kingmesal)! - A workers suite cannot see a Cloudflare credential, and the guard that says so cannot be emptied.
  
  [#198](https://github.com/pithy-sh/pithy/issues/198) stopped unit suites authenticating against a live account, and the fix exempted every `*.workers.test.ts` project on a sound reason: workerd inherits nothing from the host, so there is no ambient token to blank. That answers **inheritance** and says nothing about **declaration**. A `cloudflareTest({ miniflare: { bindings } })` entry writes a host-computed value into workerd's `process.env` by design — five configs use it for `SECRETS_ENCRYPTION_KEYS: devEncryptionKeys()`, a key minted for the test and exactly what bindings are for — and the shape one line over is `CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN`. Nothing refused it. The exemption was a door.
  
  **Two gates close it, and they are halves rather than duplicates.** `vitest.workers.setup.ts` at the repository root runs inside workerd and throws on any Cloudflare credential visible there, whatever put it in — a binding, a future pool option, a harness change nobody read. All seventeen workers projects load it. And `packages/cli/src/ci/testIsolation.test.ts` refuses a workers config that reads `process.env` at all. Neither is redundant: a declaration reading the operator's shell carries nothing on a machine with no token exported, which is every CI runner, so the runtime guard passes a real leak on exactly the machine the gate has to be trusted on. Measured — a planted `process.env.CLOUDFLARE_API_TOKEN ?? ""` ran 166 tests green with no token exported. The scan owns the declaration; the guard owns the runtime.
  
  **The runtime guard reads the bindings, not only `process.env`, because a compatibility flag decided whether those are the same thing.** A declared binding lands in `process.env` only while the config states `compatibilityFlags: ["nodejs_compat"]`. Measured on `@pithy-sh/core`: delete that one line, declare `bindings: { CLOUDFLARE_API_TOKEN: "leaked-nocompat" }`, and the whole set goes green — the scan returns `[]`, the workerd assertions pass, and the credential is fully readable from any test through `env` from `cloudflare:test`. Blindness cannot be detected from inside either: with the flag and without it, `typeof process` is `"object"`, the key set is the same seven, and `process.version` is `"v22.19.0"`. So the guard reads the bindings themselves, where no flag can hide them, and `testIsolation.test.ts` holds every workers config to the flag — a suite exercising a workerd the deployed Worker is not is worth refusing on its own.
  
  **The source scan follows the imports rather than the file name.** Its own docblock rejected a narrower rule as "walked around by a helper that reads the environment one call away", and a rule scoped to `vitest.workers.config.ts` had that hole: all seventeen import `../../vitest.shared`, where an `export const HOST_TOKEN = process.env.CLOUDFLARE_API_TOKEN ?? ""` would be invisible and would flow straight into a `bindings` entry. The population is now every repository module a config reaches, transitively — derived by walking relative imports, so the next one is covered by the commit that adds it — and a specifier the walk cannot resolve is reported rather than skipped. The stripper it reads through is string-aware for the same reason: a `//` inside a URL and a `/*` inside a `**/*` glob each forged a comment that blanked a real `process.env` read, and both were silent.
  
  **`visibleCredentialKeys` is the one new export**, on `@pithy-sh/cloudflare`'s `src/env/devVars`. It answers which of `CLOUDFLARE_ENV_KEYS` an environment carries a non-empty value for — non-empty, because `vitest.shared.ts` pins all four to `""` and the CLI's `process.env` overlay already reads a blank as unset. That module imports nothing at all, and now must keep importing nothing: it is bundled into workerd as well as run on the host, so a `node:` import in it breaks seventeen suites at collection.
  
  **The guard is gated on doing something, which for one review it was not.** Every check around it proved seventeen configs cite the file and that the file exists. Replace its body with `export {};` and all of them stay green — 18 passed in the CLI gate, 169 in `@pithy-sh/core`'s workers project — with the whole mechanism retired in silence. That is this repository's named recurring defect one level up from where the change looked for it. So the guard records its scan on `globalThis` and `packages/core/src/worker/envIsolation.workers.test.ts` reads the record back from inside workerd, where the guard runs. The throw is the one clause still held by text, and deliberately: proving it at runtime means putting a live credential into a real workers pool.
  
  **The scaffolded config is scanned too.** `templates/starter/vitest.workers.config.ts` can state neither setup file — both are absolute paths only this checkout has — so it stays out of the walk that loads configs. It does not stay out of the source scan, which names no path and forbids a text. It is the one workers config in this tree that becomes somebody else's code, so a scaffolded `bindings: { CLOUDFLARE_API_TOKEN: … }` would ship from here and reach *their* account.
  
  **Nothing changes for an adopter's own repository.** The scaffold is unchanged, and the guard is a repository-root file that `pithy init` does not copy. What moves in these tarballs is a `setupFiles` line in seventeen `vitest.workers.config.ts` files that pack with their `src`, plus the new function — no runtime code, and nothing an import of `@pithy-sh/<capability>` reaches.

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

- [#103](https://github.com/pithy-sh/pithy/pull/103) [`c58405e`](https://github.com/pithy-sh/pithy/commit/c58405ef35bf57cbd0ddf70c5f8651bba90d6b4f) Thanks [@kingmesal](https://github.com/kingmesal)! - Everything between the control-plane seam and a management client that can actually address a project and read something from it.
  
  **A Worker's address is declared once.** `domains: { prod: { pattern, zone } }` in a Worker's own `pithy.config.ts`, per environment, and the `routes` entry with `custom_domain` and `vars.BASE_URL` are generated from it. Three commands used to reconstruct that address three different ways — `pithy env` scraped the first route, `email provision` and `turnstile` read a hand-set `BASE_URL`, and `deploy` scraped whatever URL wrangler last printed — and nothing noticed when they disagreed. One resolver replaces all three, preferring the declaration, falling back to a route and then to the var, so a project that predates this keeps working and is never told to migrate. `pithy init` and `pithy worker add` ask for it against the account's **real Cloudflare zones**, so a typo fails at `init` with a list of what exists rather than at `deploy` with a Cloudflare error to decode; the prompt is skippable, and it degrades to free text when the account is unreachable.
  
  **`pithy deploy` proves the Worker it shipped is the one answering.** `GET /health` now reports the running build, and deploy probes the *declared* domain and asserts the version matches what it just shipped. A liveness check would not catch the failure worth catching — the old version answering happily at the declared domain while the deploy landed somewhere else. It retries through propagation, and reports a gradual rollout as inconclusive rather than failed.
  
  **`CF_VERSION_METADATA` is finally bound.** The logger has always read it and `docs/LOGGING.md` has always documented it, but no template declared the binding, so the `version` field was absent in every scaffolded project and nobody could correlate a log line to the deploy that produced it. Both scaffolds now emit it, `pithy upgrade` adds it to an existing project, and a parity test holds the two generators together — two unsynchronised producers is *how* it went missing. The id reaches five consumers: every log record, every audit event, the control-plane manifest, a `pithy-worker-version` header on every control-plane response, and the deploy check.
  
  **The manifest reports both version axes.** The Cloudflare build id says *which build* — the answer for forensics. The composed `@pithy-sh/*` versions, per capability and never aggregated, say *which features* — the answer for "should this customer upgrade" and "who is exposed to what we just fixed". A Worker cannot read its own `package.json`, so each package's version is stamped into a committed constant with a CI check against drift.
  
  **Registration is self-sufficient.** `pithy dashboard connect` resolves the Worker URL itself instead of demanding `--worker-url`, names its Worker and refuses ambiguity in a multi-Worker project, and sends the seam's `basePath` — the one address a client cannot discover, because it *is* the manifest's address. Without it an adopter who mounted the seam at `/admin` registered cleanly, passed the ping at the assumed path, and then 404'd on every call.
  
  **Admin routes on the capabilities that shipped before the seam.** `@pithy-sh/auth` (find and read users with sessions and devices; revoke a session, sign a user out everywhere, revoke a device — no impersonation), `@pithy-sh/audit` (page the trail, read one event in full), `@pithy-sh/email` (jobs by status and in detail, retry, the suppression list), `@pithy-sh/ledger` (balances and history, read-only). Least-privilege scope per operation, audited including reads, keyset pagination on every list through one shared core helper, and each declaration drift-tested against the router that actually mounted.
  
  **The replay guard holds.** A control-plane token is now spendable exactly once, claimed with `INSERT … ON CONFLICT DO NOTHING` on the `jti` primary key — strongly consistent, wherever the requests land. The KV guard it replaces had no compare-and-set and was eventually consistent across colocations, so a replay arriving at a different colo inside the propagation window passed. Narrow is not harmless: a nudge sends real people a second email. KV stays selectable behind the same interface with the race stated; the D1 default needs no KV namespace at all.

- [`6f31178`](https://github.com/pithy-sh/pithy/commit/6f311786f8e2784d4fae7d95c9070e16e37e48c5) Thanks [@kingmesal](https://github.com/kingmesal)! - Seed any test environment from your own Zod-typed fixtures — local or live — with `pithy seed`. Author a `defineSeed` set once and it composes library-before-app, exactly like a migration, validating every row against your real table schemas before a single insert runs. D1 and KV writes are idempotent and never destructive; media assets upload to Images or Stream once and record their UUID for every run after. Production stays opt-in twice over: a set must list it explicitly, and the command still refuses without an exact confirm phrase.

- [`af1871b`](https://github.com/pithy-sh/pithy/commit/af1871b7e467d4e69e287038deaa0023e9c94ac3) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy token mint` creates scoped, least-privilege, account-owned Cloudflare API tokens for each job and stores them where you point it — no hand-crafting tokens in the dashboard. One `ci-system` credential covers your CI pipeline and grows as capabilities declare what they need; worker-consumer tokens (like the secrets manager's) land in the CF Secrets Store. Mint, list, rotate, and revoke, all non-interactive and `--json`.

- [#36](https://github.com/pithy-sh/pithy/pull/36) [`e92a9a0`](https://github.com/pithy-sh/pithy/commit/e92a9a0d3658745909e36d7d4c42a53716351653) Thanks [@kingmesal](https://github.com/kingmesal)! - New package: `@pithy-sh/cloudflare` — one encapsulated client for every out-of-Worker Cloudflare operation. Adds the `cloudflare/*` error codes to the core error taxonomy.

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

- [#57](https://github.com/pithy-sh/pithy/pull/57) [`24ae9cd`](https://github.com/pithy-sh/pithy/commit/24ae9cd339894399b424506902bcf7076ff6530b) Thanks [@kingmesal](https://github.com/kingmesal)! - New package: `@pithy-sh/audit` — a D1-backed, queryable audit trail with a core emit seam and a CLI companion emitter, so both Workers and CLI commands record who did what, when, and whether it succeeded — attributed to the right CF actor. Core gains the `emit()` audit seam, the `audit/*` error codes, and the shared `withD1Retry` helper; `@pithy-sh/cloudflare` gains a user/token identity reader for actor resolution.

- [`9b5f242`](https://github.com/pithy-sh/pithy/commit/9b5f242a1e522feb1f7c04d7357bcdbc590bce9d) Thanks [@kingmesal](https://github.com/kingmesal)! - New package: `@pithy-sh/secrets` — per-environment secret storage (CF Secrets Store or encrypted D1) with a worker-only master key, a singleton secrets manager per environment, automatic at-rest key rotation, and an environment-aware `pithy secrets` CLI that routes global secrets to every environment.

- [#100](https://github.com/pithy-sh/pithy/pull/100) [`0bb29e2`](https://github.com/pithy-sh/pithy/commit/0bb29e26617e3003ea1229415b623e0bb658f205) Thanks [@kingmesal](https://github.com/kingmesal)! - Every resource, secret, and token Pithy provisions is now named for your project, so two projects in one Cloudflare account can never quietly share — or destroy — each other's data.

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

- [`cf37943`](https://github.com/pithy-sh/pithy/commit/cf37943eb1a7853462f23a55c2dc12fe9a7d5c8f) Thanks [@kingmesal](https://github.com/kingmesal)! - Report the sentence a Workflow step raised, not the platform's prose about durable execution.
  
  The Workflows engine writes its own error over the instance when a step raises `NonRetryableError`. So the moment [#338](https://github.com/pithy-sh/pithy/issues/338) made a duplicate `pithy secrets create` terminal — 32.2 seconds down to 0.9 — the answer it gave stopped being about the secret. `dispatchAndPoll` now reads the failed step out of `steps[]` and reports what it raised. **`Secret 'api-token' already exists.`**, where the run before said `Workflow replay-staging-secrets-write did not complete (errored).`
  
  Read in the primitive, so every dispatch that polls a Workflow gains it at once — secrets write and probe, payments reconcile, vector reprocess.
  
  A step's text is promoted into the public `message` only when it is provably one the kit authored: a `PithyError` by name, or the `<code>: <message>` shape `classifiedSteps` writes. A foreign throw, a bare string, and the engine's own prose stay in `detail`, which the HTTP codec strips. Nothing that was not already public becomes public.
  
  `stepFailure.test.ts` is the gate. Its instances are not illustrations — they were read off a real Workflows engine under `wrangler dev`, and it fails if a platform sentence reaches an operator in place of a step's. It was planted against: reporting the instance error turns all five captures red.

- [`5f1dd10`](https://github.com/pithy-sh/pithy/commit/5f1dd10965494118a94ef5f0f11c1fd8726b9674) Thanks [@kingmesal](https://github.com/kingmesal)! - Carry a terminal Workflow step's `action` to the operator, so the remedy survives the boundary.
  
  [#349](https://github.com/pithy-sh/pithy/issues/349) got the step's sentence to the CLI. The line under it still died at the step: the engine records a throw's message and nothing else, and `classifiedSteps` wrote `${code}: ${message}`, so `SecretAlreadyExistsError`'s ``Use `update` to change an existing secret.`` had no field to ride in. A duplicate `pithy secrets create` said what was wrong and not what to do, where every other `PithyError` reaching the CLI says both.
  
  The encoding is a stated separator — one newline — and it lives in `@pithy-sh/core`'s `workflow/stepMessage.ts`, written by `classifiedSteps` and read by `@pithy-sh/cloudflare`'s `kitSentence`. One statement, two callers, no restatement. JSON was the other candidate and lost on the surface nobody controls: a step's raw text is read by a human in the Cloudflare dashboard, and a JSON blob there is worse than the two lines it would replace. A newline rather than a printable delimiter because a promoted message may not contain one — the rule [#349](https://github.com/pithy-sh/pithy/issues/349) already enforced — which is what makes the split total instead of best-effort. With no action the wire is byte-identical to what [#349](https://github.com/pithy-sh/pithy/issues/349) captured.
  
  Driven through the real CLI against a real local Workflows engine, `pithy secrets create` on a name that already exists now prints
  
  ```
  Secret 'api-token' already exists.
  Use `update` to change an existing secret.
  ```
  
  A step that states no remedy still prints one line and nothing after it — no empty line, no trailing separator, no `undefined`. `detail` does not cross, is not read into the encoding, and has no field to cross in.
  
  The gate is in `stepFailure.test.ts`, where both ends meet: the real `classifiedSteps` must produce a hand-written wire, and that same wire must read back as the stated sentence and action. Neither end can move without moving the literal. It was planted against — changing core's separator turns eight tests red across both packages.

- [`bc3c8ec`](https://github.com/pithy-sh/pithy/commit/bc3c8ec8efb26028878aaf5bac1d276ff159149e) Thanks [@kingmesal](https://github.com/kingmesal)! - Report a terminal Workflow failure under the raising error's own code and status, not the transport's.
  
  [#349](https://github.com/pithy-sh/pithy/issues/349) got the step's sentence to the CLI and [#353](https://github.com/pithy-sh/pithy/issues/353) got its remedy. The `code` and the `status` were still `dispatchAndPoll`'s: it threw `CloudflareRequestError`, which fixes `cloudflare/request_failed` and 502 by construction, so `pithy secrets create` on a name that already exists answered with a 502 for a fault the step raised as `secrets/already_exists` with 409. **502 says the far side is broken and to try later; 409 says the thing exists and to do something else.** Anything branching on the pair — a retry loop, a CI step, an operator deciding whether to page — was told the opposite of what happened, and `cloudflare/request_failed` sent the reader at Cloudflare for a fault Cloudflare had nothing to do with.
  
  Four outcomes now, and a caller tells them apart on `code` alone:
  
  | What happened | Code | Status |
  |---|---|---|
  | A step raised, and the kit pins a status for its code | that code | that status |
  | The run ended terminally, nothing attributable | `core/workflow_failed` | 500 |
  | The dispatch or a poll could not be delivered | `cloudflare/request_failed` | 502 |
  | This client stopped waiting; the instance may still finish | `core/upstream_timeout` | 504 |
  
  The first two are terminal. The last two are not, and only they may be retried.
  
  **No fourth field crosses the durable boundary.** Nothing but `code`, `message` and `action` survives a step — the engine records the throw's text and discards the throw — and reopening the format [#353](https://github.com/pithy-sh/pithy/issues/353) froze against a measurement buys nothing here: every kit member pins `status` to one literal, so the code *is* the status. `kitErrorStatus` reads it off the union. A code the kit does not define has no pinned status, and rather than invent one the boundary says so with `core/workflow_failed` and keeps the step's own sentence.
  
  `core/workflow_failed` is a 500, deliberately not a 502: the durable job is the kit's own code in the operator's Worker, and its step journal — which `detail` names — is where the answer is.
  
  `detail` still does not cross. The only fields promoted from the far side are `message` and `action`, both already public and both already proved kit-authored.
  
  The gate is in `stepFailure.test.ts`: every captured instance states its expected code and status as hand-written literals, and the set of codes a terminal fault can arrive under is asserted disjoint from the transport's. Planted against five ways — restoring the old boundary turns 18 tests red across both packages.

- [`a81d012`](https://github.com/pithy-sh/pithy/commit/a81d0123dd13dfb41736927bc47801a6e475a095) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker created through the API runs on a compatibility date its caller chose. **`createWorker` requires one.**
  
  `CloudflareWorkersManager.createWorker` supplied `2026-04-07` when the caller named none. It was not broken — that date is past [#385](https://github.com/pithy-sh/pithy/issues/385)'s fix — but it sat below the `2026-06-01` floor `compatibility.ts` holds every other Worker in this repository to, and it was the one date [#388](https://github.com/pithy-sh/pithy/issues/388)'s gate could not reach: the gate reads `wrangler.jsonc` manifests, and this was a TypeScript constant. [#388](https://github.com/pithy-sh/pithy/issues/388) named the hole in its own docstring rather than move a number in passing.
  
  **Moving it to the floor was the obvious answer and it is the wrong one.** A compatibility date is a behavior contract, not a version number — it is the date workerd pretends it is — and this one lands on Workers in accounts that are not ours. Re-picking the number changes what an existing caller's Workers run, silently, for somebody who never asked. And the new number goes stale on exactly the schedule the old one did, with the same gate still unable to see it. `compatibility.ts` makes that argument about `2026-03-03` already: *the minimum that fixes the last bug is exactly the number `2025-01-01` once was.*
  
  Requiring the date removes the class instead of re-picking the number, which is the move [#377](https://github.com/pithy-sh/pithy/issues/377), [#366](https://github.com/pithy-sh/pithy/issues/366) and [#394](https://github.com/pithy-sh/pithy/issues/394) each took. It is also the cheaper break: a caller who wanted `2026-04-07` writes `2026-04-07` and gets precisely what they had, and everybody else finds out at compile time rather than from a behavior change in production. `WorkersProvisioner` already promised this one level up — *"it carries no environment- or product-specific defaults"* — and the manager under it was the one place that was untrue.
  
  `metadata` may no longer also carry `compatibility_date`, and a date that is not an ISO date is refused here rather than by a 400 from Cloudflare. Two ways to state one contract is a precedence rule to remember, which is what this change exists to delete.
  
  **[#388](https://github.com/pithy-sh/pithy/issues/388)'s gate has no exception left.** Its docstring said so and now says why it does not.
  
  The reasoning is at the site, on `createWorker`, not only in the issue.

- [`52b27f7`](https://github.com/pithy-sh/pithy/commit/52b27f7f67b5741ead702323d57754f2c07a4aad) Thanks [@kingmesal](https://github.com/kingmesal)! - The published floors are audited at the floor, and four of them were handing adopters a critical.
  
  `bun audit` reads the lockfile — the versions *we* resolved. An adopter has neither our lockfile nor
  our resolution and lands wherever their own resolver puts them, which for a caret range can be the
  bottom of it. [#397](https://github.com/pithy-sh/pithy/issues/397) set the floors on the strength of a lockfile audit, which answers a different
  question. Pin every published caret at its own minimum, install that, and audit it, and the answer
  before this change was **36 vulnerabilities — 2 critical, 16 high, 14 moderate, 4 low.**
  
  **`handlebars` moves from `^4.7.8` to `^4.7.9`** in `@pithy-sh/email`, where it is a runtime
  dependency. The advisory range is `>=4.0.0 <=4.7.8` and the floor sat exactly on its top: JavaScript
  injection via AST type confusion, critical, plus four highs. `4.7.9` is the only fixed release.
  
  **`js-base64` moves from `^3.7.0` to `^3.9.2`** in `@pithy-sh/cloudflare`. `js-base64@3.7.0` declares
  `mocha` as a *runtime* dependency — an upstream packaging fault, fixed later — so the old floor pulled
  `nanoid`, `minimatch`, `js-yaml`, `serialize-javascript` and `diff` into an adopter's tree with
  fourteen advisories between them. `3.9.2` has no dependencies at all.
  
  **`@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` move from `^3.700.0` to `^3.1111.0`**, for
  `fast-xml-parser <5.7.0` — one critical, two high — plus `@smithy/config-resolver` and `uuid`.
  
  At the corrected floors the same check reports **5**: the `undici` set reached through `miniflare`,
  which no floor of ours can move and which is in no deployed Worker.
  
  **No version we install moved.** Every one of the four was already resolving above its own floor, so
  this is a declaration change with no behavior change — which is exactly why a lockfile audit could
  not see it. A floor is a security decision, so it states the lowest version that is *safe*, not the
  lowest that *works*. `docs/STACK.md` §17 carries the check to re-run.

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

- [`31a7620`](https://github.com/pithy-sh/pithy/commit/31a7620a6bc5a05d43a4ec00cb4395af28fff0a5) Thanks [@kingmesal](https://github.com/kingmesal)! - The kit writes American English, and an email job is `canceled`.
  
  **One line here is a break, and it is the `@pithy-sh/email` job status.** `EmailJobStatus` spelled its final state `cancelled`; it is `canceled` now. That string is not internal — it is a column value in `pithy_email_jobs`, the `status` field of every job the control-plane routes return, the `?status=` filter on `GET /email/jobs`, and the `status` of the `SendOutcome` a send resolves to. **If your code compares `status === "cancelled"`, or filters a job listing on it, that comparison is now always false and you must update it.** Nothing warns you: it is a string against a string, so it fails quietly by matching nothing rather than by throwing. Grep your repository for the seven-letter spelling before you take this minor.
  
  **There is no migration, and that is a fact about this moment rather than a shortcut.** `0001_init.ts` declares the column as `.addColumn("status", "text", (c) => c.notNull())` — bare text, no CHECK, no enum — so the value set lives only in Zod and the database has nothing to alter. And no database anywhere holds a row spelling it the old way: every package is `0.0.0`, `npm view @pithy-sh/email version` still 404s, and `0001_init` *is* the schema under CONTRIBUTING.md's pre-publish rule. Both halves were re-checked before the value moved. **Once a version is cut this inverts** — a status value that has been written somewhere real is history, and changing it then costs a migration plus a compatibility window for the rows already carrying it.
  
  **The two capabilities stopped spelling one concept two ways, and they got there from opposite directions.** `@pithy-sh/payments` already had `canceled` in `PurchaseStatus`, and it keeps it because it is *Paddle's* wire value — rewriting a vendor's own string would be inventing a translation layer over somebody else's API. `@pithy-sh/email`'s was the kit's own vocabulary: nobody else names those states, so the spelling was ours to pick and we picked the one the rest of the prose uses. Two arguments, one spelling. The reason is written above the enum in `email/src/data/enums.ts` so the next reader finds the decision instead of re-deriving it.
  
  **Every other package here changes prose only, and no runtime behavior moves in any of them.** Comments, doc comments, test names, Zod `.describe()` text, `docs/`, each package's own `README.md` and `docs/`, and the `templates/` starter that `pithy init` vendors — en-GB spellings became en-US throughout. The package READMEs matter more than their line count suggests: sixteen of the eighteen manifests declare no `files`, so a README ships in the tarball and is the most-read prose here. Bytes do move in these tarballs, because `src` packs whole and a `.describe()` string is runtime data an adopter can read; nothing an import reaches behaves differently. Twenty of the twenty-one packages carried at least one. `@pithy-sh/multiplayer` carried none and takes no bump.
  
  **A sweep like this is mostly a list of words it must not touch, and that list is the work.** Several near-neighbors are already correct American English and were left alone: `cancellation`, `fulfilled` / `fulfilling` / `fulfillment`, and `enrolled` / `enrolling` all keep their spelling, and only the exact words `fulfil` and `enrol` moved. `programme` was read one instance at a time rather than replaced, because it is right in both dialects when it means a broadcast and wrong when it means a scheme. Two third-party wire values that look exactly like the thing being fixed stay as they are: Lemon Squeezy sends `cancelled` and `payments/src/rails/lemonSqueezy/objects.ts` still maps `case "cancelled": return "canceled";`, which is the boundary doing its job, and Cloudflare's own build outcome in `@pithy-sh/cloudflare` is `cancelled` because that is what the API returns.
  
  **A census keeps it true.** The rule is *the words this project writes are American*, and it is now a test over committed source rather than a thing whoever greps next has to remember. It was watched failing on a planted spelling before it was trusted, and it is proven not to flag a wire value, a generated vendor notice, or a quoted third-party string — by planting one of each. The exceptions are named with their reasons beside them, which is the part a word list alone could never carry.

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

- [#461](https://github.com/pithy-sh/pithy/pull/461) [`067355c`](https://github.com/pithy-sh/pithy/commit/067355c9eb378744ea2f98a368a5f46a07e74fca) Thanks [@kingmesal](https://github.com/kingmesal)! - The documentation is on `pithy.sh/docs`, and the kit now says so.
  
  Every package README is a front door: what it is, `pithy add <name>`, and the link. 3,749 lines became 509. Five documents the site fully carries are retired, and the rest each carry a line naming the page that renders them.
  
  What stays, and why, is now one rule in `CONTRIBUTING.md`. A document a test reads off disk is specification rather than documentation — `docs/CLI.md`, the twenty-six command pages, `docs/NAMING.md`, `docs/I18N.md` — so it does not move. A document something here names reaches an adopter through a config error, so it stays where it is: eight under `docs/` and the per-package pages a manifest, a catalog entry or a source comment sends a reader to. `docs/BRAND.md`, `docs/CONVENTIONS.md` and `docs/STACK.md` are neither, because they are written for a contributor and the site does not render them.
  
  `docs/DEPLOY.md` is the fifth retirement and the only one that was also wrong. It said the scaffold is a single Worker with `wrangler.jsonc` at the root and that deploy falls back to it — but `templates/starter/apps/` is the scaffold and `scaffoldWorker` stamps into `apps/<name>/`, so the fallback it described has no scaffold to catch. Nothing in the repository read it; `docs/commands/deploy.md`, `docs/commands/migrate.md` and `docs/UI.md` linked to it, and all three now point at the site.
  
  The kit also exports what it contains. `docs/catalog.generated.json` names every capability, every command's flags and every error code the kit defines, so the site's docs check reads a value instead of a regular expression over TypeScript — the read that once lost `i18n` to a character class with no digits in it. CI fails on a stale one, because a stale export does not fail the site's check: it passes every page against a kit that has moved.
  
  `globalFlags` names the six flags parsed outside any command's `args` — `--help` and `--version` in both spellings, and the hidden `--pithier` and `--pithiest`. It is composed from the modules that answer them rather than listed, because the hidden pair was missed on the first pass and a list would have gone stale again on the seventh. Hidden from `--help` is not hidden from a docs check: `docs/commands/alias.md` documents both, and an export without them makes a page the kit's own tests pin read as citing flags that do not exist.
  
  `commands[].flags` carries every spelling citty answers to, not only the declared one — the camelCase form of a kebab-case name, and `--no-<name>` on a boolean. Both are citty's own behavior rather than ours, and both were false failures waiting to happen: `docs/commands/ui.md` puts `[--auth | --no-auth]` in its synopsis and `ui.ts`'s own description offers `--no-auth for the bare SPA`, so an export without it reported the most carefully written pages as the wrong ones.

- [`8659595`](https://github.com/pithy-sh/pithy/commit/86595955a0f190d7c8efa534c0bfed23e532b21c) Thanks [@kingmesal](https://github.com/kingmesal)! - Inbound Email Routing is verified against a live Cloudflare zone, and what arrives is now written down rather than assumed.
  
  `@pithy-sh/email` has provisioned an inbound routing rule since [#27](https://github.com/pithy-sh/pithy/issues/27), and nothing had ever pointed it at a real zone. The rule shape, the idempotency, the error paths, and — the part three other issues were waiting on — **what Cloudflare actually hands a Worker's `email()` handler** were all beliefs. They are assertions now, in `packages/email/src/bounce/inboundRouting.integration.test.ts`, gated on the `email-routing` and `email-sending` fixtures.
  
  **There is no inbox, and the suite is written around that rather than pretending otherwise.** The fixture zone's only standing rule is a catch-all that drops, and the account has zero verified destination addresses, so nothing sent there can be read from a mailbox. The Worker is the destination, so the Worker is the witness: the suite deploys a throwaway recorder, routes a real message to it, and reads back what the handler was given.
  
  What the live run settles:
  
  - The stored rule matches what `ensureWorkerRoute` posts — `matchers: [{ type: "literal", field: "to", … }]`, `actions: [{ type: "worker", value: [name] }]` — read back off the zone, never off the request.
  - A second provision reuses the rule. A remove is idempotent. A rule pointing at a Worker that does not exist is refused and leaves nothing behind.
  - **Two rules on one zone do deliver to two different Workers.** The README's "one Worker per domain" was the narrower claim, not the constraint.
  - **`message.headers` carries the authentication headers**, `Authentication-Results` and `DKIM-Signature` among them. Cloudflare stamps its own verdict with the authserv-id `mx.cloudflare.net`, above everything the sender wrote, and strips nothing below it. So a consumer reads the topmost instance and treats the rest as attacker-controlled.
  
  The trust boundary gets the weight it deserves, in `handler.workers.test.ts` against real D1: an empty message, bytes that are not a message, a truncated header block, a forged `Authentication-Results`, SQL in a recipient, an address broken across two lines, an appended `Final-Recipient`, a megabyte of body, and five thousand `Message-ID` headers. The handler never throws for any of them, which is the invariant that matters — a throw out of `email()` is a delivery failure Cloudflare retries, and the same message fails the same way, so a crash is a free amplifier.
  
  One finding is recorded rather than fixed, because fixing it is [#93](https://github.com/pithy-sh/pithy/issues/93): nothing authenticates the sender of an inbound message, so a DSN invented by anyone who can reach the routed address suppresses whatever recipient it names. The live run settles that issue's precondition — the DKIM signature survives delivery, so verifying it inside the Worker is possible.
  
  The debris sweep gains its first zone-scoped kind. An abandoned routing rule is the one piece of test debris in this repository that changes what happens to somebody's mail, so it is reaped — and only on a zone the fixture named, never on one guessed from an account.

- [#109](https://github.com/pithy-sh/pithy/pull/109) [`0ce4cea`](https://github.com/pithy-sh/pithy/commit/0ce4cea8e8995dc5fe38601fda130a65e84b95b0) Thanks [@kingmesal](https://github.com/kingmesal)! - CLI audit events now record the account-owned Cloudflare token that performed the action, instead of attributing it to `system`. Actor resolution reads the account-scoped token endpoints, which is where an account-owned token is valid — the user-scoped ones reject it. A token that cannot read its own name is attributed by id rather than lost.
  
  Fixes the `d1:write` permission mapping, which named a Cloudflare permission group that does not exist. `pithy token mint ci-system` now works.

- [#191](https://github.com/pithy-sh/pithy/pull/191) [`16163db`](https://github.com/pithy-sh/pithy/commit/16163dbc7ef1e4a2f01410edc94253f406fcd503) Thanks [@kingmesal](https://github.com/kingmesal)! - `ensureOurs` argues from arrangements that still exist. Two of its three did not.
  
  The docstring justified following a symlink at all with three worked examples. Two of them described a repository that is gone: `apps/<worker>/.dev.vars` as a link to a shared project file, and a worktree's root `.dev.vars` as a link to the main checkout's, made by `scripts/worktree.ts`. [#154](https://github.com/pithy-sh/pithy/issues/154) replaced the first with generation and removed the second, along with the `vars:local` task the same paragraph cited. Nothing in this repository creates a symlink now.
  
  A correct rule arguing from cases a reader cannot find is how a correct rule comes to look unjustified, and gets weakened by someone tidying up. So the citations are replaced, not the rule.
  
  What replaces them is stronger than the examples were. Because the kit makes no links at all, every link the walk can meet is the adopter's own — beside a planted one that is indistinguishable from it by destination. There is no arrangement of ours left to recognize by shape. And location cannot classify either: the writes that land in `<config>/<project>/` are outside every checkout by design ([#156](https://github.com/pithy-sh/pithy/issues/156)), so there is no project root available to contain to, and one that existed would refuse the adopter's link along with the planted one.
  
  [#146](https://github.com/pithy-sh/pithy/issues/146) stays, as what it is — the failure a rename over a link produces, which is why the choice is follow or refuse and never replace. A citation of a fixed defect does not rot the way a citation of a live arrangement does. `resolveWritePath`'s `apps/` reference ([#147](https://github.com/pithy-sh/pithy/issues/147)) is the same kind, and stays for the same reason.
  
  The same two citations had five producers, not one, so all five are fixed rather than the first. `atomic.test.ts` argued the containment rule from `scripts/worktree.ts` in three comments; `project/devVars.ts` described writing "through the shared file's symlink". Fixing one and filing the rest is the enumerating habit that gave this class six producers already.
  
  **Two of the five were not stale prose but instructions that fail when followed.** `packages/cloudflare/README.md` and `packages/storage/README.md` told a reader to run `bun run vars:local` before the live suites. That task was deleted with everything else in [#154](https://github.com/pithy-sh/pithy/issues/154) — it is in no `package.json` and in no `turbo.jsonc`, so the documented first step exits non-zero. Both now say what actually supplies credentials: `packages/cloudflare/.dev.vars`, a real file nothing creates, with `process.env` overlaid per key for whatever it does not set. Neither `pithy dev` nor `pithy seed` fills that gap — `apps/` is the registry, so generation reaches an adopter's Workers and never a kit package.
  
  The storage README carried a second error the first one hid, and it named the wrong package. Its live suites take credentials from `loadIntegrationCreds` in `@pithy-sh/cloudflare`, and that reads the `.dev.vars` beside *itself* — so a file in `packages/storage/` is read by nothing, whatever put it there. Anyone who followed the old step and wrote one got no error saying so, just a suite that skipped for want of credentials it was standing next to. The section now names `packages/cloudflare/.dev.vars`, and the harness says the same thing at the line that computes the path.
  
  No behavior change. The ownership rule, its two accepted limits, and every test assertion are untouched; `docs/ACCEPTED-LIMITS.md` remains where the limits are argued.

- [#225](https://github.com/pithy-sh/pithy/pull/225) [`128f0d3`](https://github.com/pithy-sh/pithy/commit/128f0d32907cbcc3856c38dc4b2d590e1423b156) Thanks [@kingmesal](https://github.com/kingmesal)! - Give the CLI a way to say no ambient credentials, and make `doctor` say where its credentials came from.
  
  `PITHY_CONFIG_DIR` relocates the config *file*. It never touched the `process.env` overlay, and that overlay is right — CI supplies `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` as environment variables and has no file at all. The consequence was that redirecting the config directory looked like isolation and was not: `pithy doctor` in an empty scratch directory reached a real Cloudflare account off a token the shell had exported hours earlier, and reported `reachable (token active)` about an account nobody in that session had named. Twice.
  
  `PITHY_OFFLINE=1` is the word that stops it, and `pithy doctor --offline` is the same word at a prompt. Pithy stops reading the credential pair out of the environment, and `doctor` reports **not checked** rather than probing. It never fails the exit — nothing was established — and the version lines say `skipped` rather than blaming a registry nobody asked. An adopter on a plane gets a full report and a green exit.
  
  It is a variable rather than a flag on every command because it bites in the one function all of them resolve credentials through, and because a variable is inherited by a spawned `pithy`, `wrangler`, or test runner. It gates the environment and not the file: a credential you wrote down is not one you forgot you exported. So `PITHY_CONFIG_DIR=/tmp/scratch PITHY_OFFLINE=1` resolves nothing at all, which is the guarantee people already believed the first variable gave them.
  
  `PITHY_CONFIG_DIR` was not made to imply it. That conflates *read config from here* with *do not use the environment*, and CI legitimately means the first without the second.
  
  Separately, and for when a call is made anyway: the `Cloudflare:` line now names **where the credentials came from**, not only which file was resolved. In CI those are different answers — the resolved path holds nothing and the environment does the authenticating — and `; from ~/.config/pithy/cloudflare.json` was the report naming a file it had not read. `credentialSource` in `--json`, beside a new `offline`.
  
  The overlay itself is unchanged, and CI with environment credentials and no file is tested to stay exactly as it was.

- [`324d771`](https://github.com/pithy-sh/pithy/commit/324d771a67866cf6ecc9aee82c36fd5d31512a60) Thanks [@kingmesal](https://github.com/kingmesal)! - Live E2E for the sign-in surface: the Google provider on localhost, and the Turnstile gate against real siteverify.
  
  Two live suites, gated on the `google-oauth` and `turnstile-widget` fixtures separately, so neither takes
  the other offline. Both boot the real auth Worker on a real port — Miniflare supplies D1 from Node,
  `node:http` supplies the port — and reach the network only for the third party each one names.
  
  Nothing completes a Google round trip. The suite asserts what only real Google can answer: the
  `redirect_uri` the app hands the browser, composed from the port this run got and the base path it
  pinned, and whether Google recognizes the credential at all. Then the trust boundary — a forged `state`,
  a spent one, a `code` that is not one, a provider answering garbage — and that social sign-in is never
  behind the humanity gate, in an app whose gate demonstrably bites.
  
  The Turnstile half is mostly refusal, because a gate watched only passing proves nothing. It runs one set
  of assertions twice: against a real widget's secret when the fixture is there, and against Cloudflare's
  documented test secrets when it is not. Cloudflare's own `result_with_testing_key` flag is what tells
  them apart, so a fixture filled in with a test key fails loudly instead of certifying a gate that never
  ran.
  
  Also adds `fixtureReportSetup`, the `globalSetup` for an integration config whose suites create nothing:
  the fixture report without the account-wide debris sweep.
- Updated dependencies [[`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64), [`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64), [`bd6b339`](https://github.com/pithy-sh/pithy/commit/bd6b339d155ee5ec0746f42f5fb0e39d21a8f33d), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`84beb3b`](https://github.com/pithy-sh/pithy/commit/84beb3b050b9f3643cfee9a11578a780cabd08df), [`35aabdd`](https://github.com/pithy-sh/pithy/commit/35aabdd1f1153ac0ccedff35f224cf9ac596daa2), [`5e93279`](https://github.com/pithy-sh/pithy/commit/5e9327927c0f59e1d94387f2880ddba0043ec600), [`d597eb3`](https://github.com/pithy-sh/pithy/commit/d597eb3c6f07c8bb47f5c00c19f7402f8327a46d), [`e04870f`](https://github.com/pithy-sh/pithy/commit/e04870fab31169f0721e9625ef8609f66a0a9f5d), [`a75a932`](https://github.com/pithy-sh/pithy/commit/a75a932b642026ed146f24bf63914ce6f0d8943f), [`da4525b`](https://github.com/pithy-sh/pithy/commit/da4525b6097fb2f8eca3a06b4a0e02ad66634b3d), [`550252e`](https://github.com/pithy-sh/pithy/commit/550252e8304bc1f9a6bf94d440c50f8a6b974616), [`3a75222`](https://github.com/pithy-sh/pithy/commit/3a752227e5030eb8f01668e1540a057b26cad163), [`7eef492`](https://github.com/pithy-sh/pithy/commit/7eef492699697a1c964da9d54059caef54c51ff9), [`704f8fa`](https://github.com/pithy-sh/pithy/commit/704f8faf6e94aafe115df7d74ac34b1f868b211f), [`57c6df1`](https://github.com/pithy-sh/pithy/commit/57c6df11e5e553de8b034aba66db929dbd165c3e), [`0f912a2`](https://github.com/pithy-sh/pithy/commit/0f912a2677ea731d16659cf6d3f5e98b11d3c53f), [`16115c4`](https://github.com/pithy-sh/pithy/commit/16115c463287cd9222aaa05f9658020e43ec41b7), [`2d014a2`](https://github.com/pithy-sh/pithy/commit/2d014a29940281261a79deaba2d24a61339e3d80), [`1cf67d1`](https://github.com/pithy-sh/pithy/commit/1cf67d1a8f6e94be70643d6e3c4779eb0913612c), [`3ad79d5`](https://github.com/pithy-sh/pithy/commit/3ad79d588d0dbac87003bdbf452443775529d7a3), [`df8362f`](https://github.com/pithy-sh/pithy/commit/df8362f77007dbd9b3248785eaab0231967426ea), [`fa29441`](https://github.com/pithy-sh/pithy/commit/fa294411c8169e47f639c92e915fb248110bac08), [`19312ab`](https://github.com/pithy-sh/pithy/commit/19312aba66567a06fa46ef3394711eadd3f8bd1e), [`ffb4dfe`](https://github.com/pithy-sh/pithy/commit/ffb4dfe135a3b3bb306d9ba7a14aaa7103db14e2), [`de57027`](https://github.com/pithy-sh/pithy/commit/de57027baf1d17e3554ba7da0821224fc2457bb1), [`84e3325`](https://github.com/pithy-sh/pithy/commit/84e332579c3ce5ac2c8e0d4f5e7134a4d8105413), [`513483b`](https://github.com/pithy-sh/pithy/commit/513483b8476fd6c32ea5e880211b869a2bb8a7cb), [`3bca514`](https://github.com/pithy-sh/pithy/commit/3bca514e9bfbe1bab8ddc62a8da622af252780ea), [`5f1dd10`](https://github.com/pithy-sh/pithy/commit/5f1dd10965494118a94ef5f0f11c1fd8726b9674), [`fc7f19f`](https://github.com/pithy-sh/pithy/commit/fc7f19f6a4248eef00c98d6e907a14846a99a169), [`6e3c977`](https://github.com/pithy-sh/pithy/commit/6e3c977fe0aa7d0644aeac8a07c4032b5432d764), [`fe6081a`](https://github.com/pithy-sh/pithy/commit/fe6081a7d517789e81b7772ed2dea7a56a2fb745), [`bc3c8ec`](https://github.com/pithy-sh/pithy/commit/bc3c8ec8efb26028878aaf5bac1d276ff159149e), [`cd5c150`](https://github.com/pithy-sh/pithy/commit/cd5c1504739fbf39513cd5b0dc469093007df903), [`5ff5dd1`](https://github.com/pithy-sh/pithy/commit/5ff5dd1ad98c9ab469436c7fa2425e38c0662a18), [`b1bf0fb`](https://github.com/pithy-sh/pithy/commit/b1bf0fbee38e1f2e3854b529502e8046f7327f49), [`bc1ddf1`](https://github.com/pithy-sh/pithy/commit/bc1ddf137d253790dc74633b09cb505fb1865bd6), [`47e40ff`](https://github.com/pithy-sh/pithy/commit/47e40ff274e03100da64b87f5af190bf3025f2e4), [`36a66e7`](https://github.com/pithy-sh/pithy/commit/36a66e70630552c86722c71e62783a42cc094f27), [`36a66e7`](https://github.com/pithy-sh/pithy/commit/36a66e70630552c86722c71e62783a42cc094f27), [`2ea39d9`](https://github.com/pithy-sh/pithy/commit/2ea39d946f458d78a25fa54f47584cd98a982dfc), [`2ea39d9`](https://github.com/pithy-sh/pithy/commit/2ea39d946f458d78a25fa54f47584cd98a982dfc), [`0133b53`](https://github.com/pithy-sh/pithy/commit/0133b53ccec0eb03664bb3ff289a19f4c716d33c), [`8c90e2c`](https://github.com/pithy-sh/pithy/commit/8c90e2c5b22b5a16e8372450af0d8068cfdacd29), [`4ef5951`](https://github.com/pithy-sh/pithy/commit/4ef595178dddfc38e128f16c560cb9aa7769f1ae), [`05fb8b4`](https://github.com/pithy-sh/pithy/commit/05fb8b4c83d0cd2aa923709cc0dac00010b1971d), [`55af6d2`](https://github.com/pithy-sh/pithy/commit/55af6d2e421b8f476901e914124648e0c0ba0334), [`802513a`](https://github.com/pithy-sh/pithy/commit/802513a473828eee404b08d328a912b6b1faa8a4), [`31a7620`](https://github.com/pithy-sh/pithy/commit/31a7620a6bc5a05d43a4ec00cb4395af28fff0a5), [`2337456`](https://github.com/pithy-sh/pithy/commit/2337456baed2faba0372d19d88489eb4ad80254b), [`31dd6e9`](https://github.com/pithy-sh/pithy/commit/31dd6e935b157a5dac4d23eec9ca2f5b60b4f3b3), [`1071ace`](https://github.com/pithy-sh/pithy/commit/1071aceaad8a9d9e4acc9ac8b14c239cdc6ffe31), [`c9f2016`](https://github.com/pithy-sh/pithy/commit/c9f2016f3472213f9360bce740cac969f1efb632), [`a9d0368`](https://github.com/pithy-sh/pithy/commit/a9d0368637888d18a136251e41e97de3dd08347b), [`818a596`](https://github.com/pithy-sh/pithy/commit/818a59624d1b2fa4370cd713abb66f3bdbbc746f), [`829ead9`](https://github.com/pithy-sh/pithy/commit/829ead903f8b41574f3581d659761e88a2d56d9a), [`b9219d8`](https://github.com/pithy-sh/pithy/commit/b9219d83ab90b7bc69ede9b590f2cc7ee5855d35), [`2bfb410`](https://github.com/pithy-sh/pithy/commit/2bfb41068b43979e5ff127b20bb5193b7a724410), [`aaaeeff`](https://github.com/pithy-sh/pithy/commit/aaaeeffce8e921e2dbf71e946768cffd1da6cace), [`bb65b40`](https://github.com/pithy-sh/pithy/commit/bb65b409a2c1fcdf262de7d39c00314ff135979c), [`dd224b1`](https://github.com/pithy-sh/pithy/commit/dd224b1aeffcb0bc9b0c105015acc5b460817d94), [`3c8ffb3`](https://github.com/pithy-sh/pithy/commit/3c8ffb30480595354e83447c8dda2e2e9611f4a1), [`0ee382b`](https://github.com/pithy-sh/pithy/commit/0ee382b9c6eafbbe42f79fd9ac225ed11bbfb03f), [`fcb9502`](https://github.com/pithy-sh/pithy/commit/fcb950247371ca44c978b600d5bc1bdbd72b93b9), [`1f6afb8`](https://github.com/pithy-sh/pithy/commit/1f6afb89661b03639018c6854616d8a26931d24b), [`c645d19`](https://github.com/pithy-sh/pithy/commit/c645d190022da1bde420d1f03c30bbd98f007234), [`c58405e`](https://github.com/pithy-sh/pithy/commit/c58405ef35bf57cbd0ddf70c5f8651bba90d6b4f), [`67d2cc4`](https://github.com/pithy-sh/pithy/commit/67d2cc4633f0fd66e328092e2aabce1dead48713), [`5668f08`](https://github.com/pithy-sh/pithy/commit/5668f0874a8df0fa9ad8477f3e1b48b46c181054), [`a4ab423`](https://github.com/pithy-sh/pithy/commit/a4ab423f07fd8d77061930c602444d5e9562d208), [`6f31178`](https://github.com/pithy-sh/pithy/commit/6f311786f8e2784d4fae7d95c9070e16e37e48c5), [`288848e`](https://github.com/pithy-sh/pithy/commit/288848e849f2aadf1f9444b3db03d94b781a0e1b), [`d74ce14`](https://github.com/pithy-sh/pithy/commit/d74ce140f5c19848eb7415d6b6ee86815107f83c), [`14ea4eb`](https://github.com/pithy-sh/pithy/commit/14ea4ebc48d29c0ee4bce102998afdadba39458f), [`af1871b`](https://github.com/pithy-sh/pithy/commit/af1871b7e467d4e69e287038deaa0023e9c94ac3), [`e92a9a0`](https://github.com/pithy-sh/pithy/commit/e92a9a0d3658745909e36d7d4c42a53716351653), [`535755a`](https://github.com/pithy-sh/pithy/commit/535755a799a16e290b745eb18cf50aba6113bbbe), [`a9fe34f`](https://github.com/pithy-sh/pithy/commit/a9fe34f7d3a1ec4bb881de3604b0f37d7ebcf982), [`f238b0a`](https://github.com/pithy-sh/pithy/commit/f238b0a63d16608bf203ffc763f800f29d535a80), [`b22db91`](https://github.com/pithy-sh/pithy/commit/b22db91d2dcd39b4c95bd53f082c98e5df952fff), [`0ad7c74`](https://github.com/pithy-sh/pithy/commit/0ad7c744a8898824e1dc9de075afec7dd81f079a), [`4b57172`](https://github.com/pithy-sh/pithy/commit/4b57172c27bf872d751f1bbe48eff412aedb9c02), [`2811006`](https://github.com/pithy-sh/pithy/commit/2811006b836a63d56002e0858ec6db697698807e), [`d42946d`](https://github.com/pithy-sh/pithy/commit/d42946d4ad2c6b78240fb99f29fb85dc5ff30ae2), [`309a384`](https://github.com/pithy-sh/pithy/commit/309a38476c57f4d33e01f67cc08f06436bf292e2), [`5dc508a`](https://github.com/pithy-sh/pithy/commit/5dc508a20d19c6e03beca35b799df8df9e772252), [`241ce03`](https://github.com/pithy-sh/pithy/commit/241ce0371d16cd9883ac7fdb7badc04247ca3a04), [`fdba68c`](https://github.com/pithy-sh/pithy/commit/fdba68c1daffe094d566b0f37ba305ca2f715f85), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`e5b8a60`](https://github.com/pithy-sh/pithy/commit/e5b8a6072612d8e0a331833c0bc6e2b7c86b9ce4), [`14ea4eb`](https://github.com/pithy-sh/pithy/commit/14ea4ebc48d29c0ee4bce102998afdadba39458f), [`5d69fb5`](https://github.com/pithy-sh/pithy/commit/5d69fb57c06d6a8d28a2bce43ccc3cf6e0c04097), [`d60788a`](https://github.com/pithy-sh/pithy/commit/d60788ac98e4317368156bdac438cebd621788a2), [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6), [`16163db`](https://github.com/pithy-sh/pithy/commit/16163dbc7ef1e4a2f01410edc94253f406fcd503), [`532e438`](https://github.com/pithy-sh/pithy/commit/532e4381fe863d723734cb16841411d5d7541c52), [`96e5f51`](https://github.com/pithy-sh/pithy/commit/96e5f5120fd496665bb1019d8465183ae9e02e5a), [`24ae9cd`](https://github.com/pithy-sh/pithy/commit/24ae9cd339894399b424506902bcf7076ff6530b), [`b84ec9e`](https://github.com/pithy-sh/pithy/commit/b84ec9ec2b785d4756067f6fdc8c4780bf978e1e), [`0bb29e2`](https://github.com/pithy-sh/pithy/commit/0bb29e26617e3003ea1229415b623e0bb658f205), [`3c011eb`](https://github.com/pithy-sh/pithy/commit/3c011eba0febe0f9c2a179388e48905beae17e1e), [`6f31178`](https://github.com/pithy-sh/pithy/commit/6f311786f8e2784d4fae7d95c9070e16e37e48c5), [`3a65e71`](https://github.com/pithy-sh/pithy/commit/3a65e71641d23d34a73d0b73128c7c02f0e65410)]:
  - @pithy-sh/core@0.1.0
