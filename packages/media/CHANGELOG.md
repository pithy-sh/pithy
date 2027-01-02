# @pithy-sh/media

## 0.9.2

### Patch Changes

- Updated dependencies [[`86230c2`](https://github.com/pithy-sh/pithy/commit/86230c27294dc312849fd45935327ffb97e186db), [`f9f6d68`](https://github.com/pithy-sh/pithy/commit/f9f6d6834948e161af952ff34fbda2dfa4ad2caf)]:
  - @pithy-sh/core@0.30.0
  - @pithy-sh/cloudflare@0.13.1
  - @pithy-sh/secrets@0.7.2
  - @pithy-sh/storage@0.8.2

## 0.9.1

### Patch Changes

- Updated dependencies [[`35a2f5d`](https://github.com/pithy-sh/pithy/commit/35a2f5dabe6a1280ac6a17577155bafe6983fc87), [`58b2a2e`](https://github.com/pithy-sh/pithy/commit/58b2a2e8d4fa0cf0211fcd5fff9f67e67e637463), [`6129ec7`](https://github.com/pithy-sh/pithy/commit/6129ec7ab4bb4d3c85eda1e0b8c7fdc7f1205664), [`57c5d31`](https://github.com/pithy-sh/pithy/commit/57c5d3164f9b64ae67968ee67ceed2f1cdfbcd5b), [`2ab1d46`](https://github.com/pithy-sh/pithy/commit/2ab1d46c415c5ef10c2b0406424de5dc56b38fe1)]:
  - @pithy-sh/core@0.29.0
  - @pithy-sh/cloudflare@0.13.0
  - @pithy-sh/secrets@0.7.1
  - @pithy-sh/storage@0.8.1

## 0.9.0

### Minor Changes

- [#1074](https://github.com/pithy-sh/pithy/pull/1074) [`615f790`](https://github.com/pithy-sh/pithy/commit/615f7904d08e30e0b4c11d195ac81191d14254b9) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker loads each capability's routes, schemas and messages on the first request that needs them, not at startup, so it starts in a fraction of the CPU and stays well inside Cloudflare's startup limit. A capability built outside the kit hands core a loader for its routes; see the capability guide.

### Patch Changes

- Updated dependencies [[`615f790`](https://github.com/pithy-sh/pithy/commit/615f7904d08e30e0b4c11d195ac81191d14254b9), [`0520147`](https://github.com/pithy-sh/pithy/commit/05201479b4e0201f8b68d6333e41e0a96d526d5b)]:
  - @pithy-sh/core@0.28.0
  - @pithy-sh/secrets@0.7.0
  - @pithy-sh/storage@0.8.0
  - @pithy-sh/cloudflare@0.12.0

## 0.8.11

### Patch Changes

- Updated dependencies [[`eb4e770`](https://github.com/pithy-sh/pithy/commit/eb4e770abd44b560388981e025e773b840597e7b), [`74567f8`](https://github.com/pithy-sh/pithy/commit/74567f80ddd562412af53ec1910deb9200f06235), [`29cccdf`](https://github.com/pithy-sh/pithy/commit/29cccdfa2f85a55d6216616c548069e1fb5bf708), [`d6293f6`](https://github.com/pithy-sh/pithy/commit/d6293f63802dc0414abcde48bff62bc36f41bc7c)]:
  - @pithy-sh/core@0.27.0
  - @pithy-sh/cloudflare@0.11.1
  - @pithy-sh/secrets@0.6.15
  - @pithy-sh/storage@0.7.13

## 0.8.10

### Patch Changes

- Updated dependencies [[`334ffe3`](https://github.com/pithy-sh/pithy/commit/334ffe39d4f28c12d6c80b40327df60f46011e50)]:
  - @pithy-sh/core@0.26.0
  - @pithy-sh/cloudflare@0.11.0
  - @pithy-sh/secrets@0.6.14
  - @pithy-sh/storage@0.7.12

## 0.8.9

### Patch Changes

- Updated dependencies [[`928aeb1`](https://github.com/pithy-sh/pithy/commit/928aeb17d5eafba2751b902bdc6abad416cfe56e), [`0d3be61`](https://github.com/pithy-sh/pithy/commit/0d3be612809df0f37e3f40428a9aa89e2326fa73)]:
  - @pithy-sh/core@0.25.0
  - @pithy-sh/cloudflare@0.10.8
  - @pithy-sh/secrets@0.6.13
  - @pithy-sh/storage@0.7.11

## 0.8.8

### Patch Changes

- Updated dependencies [[`5e09159`](https://github.com/pithy-sh/pithy/commit/5e09159dd34e845573a4f555afdb4f5f01443c86)]:
  - @pithy-sh/core@0.24.0
  - @pithy-sh/cloudflare@0.10.7
  - @pithy-sh/secrets@0.6.12
  - @pithy-sh/storage@0.7.10

## 0.8.7

### Patch Changes

- Updated dependencies [[`6889209`](https://github.com/pithy-sh/pithy/commit/6889209c48ef9df9e1511432fe1b070d98f57af7), [`197657e`](https://github.com/pithy-sh/pithy/commit/197657e0bf1f60f656291c6f03e70991bcc90838)]:
  - @pithy-sh/core@0.23.0
  - @pithy-sh/cloudflare@0.10.6
  - @pithy-sh/secrets@0.6.11
  - @pithy-sh/storage@0.7.9

## 0.8.6

### Patch Changes

- Updated dependencies [[`f981136`](https://github.com/pithy-sh/pithy/commit/f98113667b52e62adb3c87fb9afc0da20dc00719), [`684b598`](https://github.com/pithy-sh/pithy/commit/684b5988cf7f067907ca917b0aa3a160201b19cd), [`358f6c4`](https://github.com/pithy-sh/pithy/commit/358f6c425d916a3976a6dd909f930d2bbd17ec88)]:
  - @pithy-sh/core@0.22.0
  - @pithy-sh/cloudflare@0.10.5
  - @pithy-sh/secrets@0.6.10
  - @pithy-sh/storage@0.7.8

## 0.8.5

### Patch Changes

- [#990](https://github.com/pithy-sh/pithy/pull/990) [`dfb0986`](https://github.com/pithy-sh/pithy/commit/dfb09868bc6650779ed618f6a0837e92134de907) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add` writes the test bindings a capability needs, so the first Workers test after `pithy add secrets` passes.
- Updated dependencies [[`dfb0986`](https://github.com/pithy-sh/pithy/commit/dfb09868bc6650779ed618f6a0837e92134de907), [`5504976`](https://github.com/pithy-sh/pithy/commit/5504976482aeaea000fa212524f0353a27310da1), [`95d7e43`](https://github.com/pithy-sh/pithy/commit/95d7e43fc18408e915e57d3f7512b0d7af56abe4)]:
  - @pithy-sh/core@0.21.0
  - @pithy-sh/secrets@0.6.9
  - @pithy-sh/storage@0.7.7
  - @pithy-sh/cloudflare@0.10.4

## 0.8.4

### Patch Changes

- [#971](https://github.com/pithy-sh/pithy/pull/971) [`9890353`](https://github.com/pithy-sh/pithy/commit/98903531e255a9a5050d8a74983f9c6fd07c2791) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker that owns its database gets its own capability hosts, so its email sends and its audit chain is checkpointed.
  
  Security: A Worker that owned its database never had its audit chain checkpointed, so a change to its audit rows went undetected.
- Updated dependencies [[`9890353`](https://github.com/pithy-sh/pithy/commit/98903531e255a9a5050d8a74983f9c6fd07c2791), [`8193d4f`](https://github.com/pithy-sh/pithy/commit/8193d4f7a5ef0d5294f7b639f0d289dcd35dc050)]:
  - @pithy-sh/core@0.20.0
  - @pithy-sh/secrets@0.6.8
  - @pithy-sh/storage@0.7.6
  - @pithy-sh/cloudflare@0.10.3

## 0.8.3

### Patch Changes

- Updated dependencies [[`bc72a45`](https://github.com/pithy-sh/pithy/commit/bc72a45f5ea7119daa21b8d27aa15fbc454d23a3), [`f48bc27`](https://github.com/pithy-sh/pithy/commit/f48bc27b3c00462a0dbd0b071fbe088e5ff38381)]:
  - @pithy-sh/core@0.19.0
  - @pithy-sh/cloudflare@0.10.2
  - @pithy-sh/secrets@0.6.7
  - @pithy-sh/storage@0.7.5

## 0.8.2

### Patch Changes

- Updated dependencies [[`ba1da3c`](https://github.com/pithy-sh/pithy/commit/ba1da3c323707f52d04831399685167df4be61ab), [`c286341`](https://github.com/pithy-sh/pithy/commit/c28634177e572427971b44afde974c5ebdb27ac1), [`7225148`](https://github.com/pithy-sh/pithy/commit/72251485c7be6669f3eabd96882d9ad75ebc17e3)]:
  - @pithy-sh/core@0.18.0
  - @pithy-sh/cloudflare@0.10.1
  - @pithy-sh/secrets@0.6.6
  - @pithy-sh/storage@0.7.4

## 0.8.1

### Patch Changes

- Updated dependencies [[`d76c6c7`](https://github.com/pithy-sh/pithy/commit/d76c6c707813f114ffd6b51b7283401cfcfd3d85), [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7), [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7), [`46fa66b`](https://github.com/pithy-sh/pithy/commit/46fa66bebccd5992912f37a55e24b61e6b88923a)]:
  - @pithy-sh/core@0.17.0
  - @pithy-sh/cloudflare@0.10.0
  - @pithy-sh/secrets@0.6.5
  - @pithy-sh/storage@0.7.3

## 0.8.0

### Minor Changes

- [#910](https://github.com/pithy-sh/pithy/pull/910) [`6a5d5ef`](https://github.com/pithy-sh/pithy/commit/6a5d5ef729b693894e8cc09e298439364bb15cd9) Thanks [@kingmesal](https://github.com/kingmesal)! - The media and turnstile analytics reads name the permission their token is missing, so a dashboard can say which grant to add.

### Patch Changes

- Updated dependencies [[`6a5d5ef`](https://github.com/pithy-sh/pithy/commit/6a5d5ef729b693894e8cc09e298439364bb15cd9)]:
  - @pithy-sh/core@0.16.0
  - @pithy-sh/cloudflare@0.9.0
  - @pithy-sh/secrets@0.6.4
  - @pithy-sh/storage@0.7.2

## 0.7.1

### Patch Changes

- Updated dependencies [[`95122de`](https://github.com/pithy-sh/pithy/commit/95122dee96200ae3c01dffa2d6959be63efe01a1)]:
  - @pithy-sh/core@0.15.0
  - @pithy-sh/cloudflare@0.8.1
  - @pithy-sh/secrets@0.6.3
  - @pithy-sh/storage@0.7.1

## 0.7.0

### Minor Changes

- [#843](https://github.com/pithy-sh/pithy/pull/843) [`13f8764`](https://github.com/pithy-sh/pithy/commit/13f876492403babf162d46207503832d4f61fb59) Thanks [@kingmesal](https://github.com/kingmesal)! - Every capability that holds rows about a person now erases them on a purge and answers for them in an export, or says it keeps them and why.

### Patch Changes

- [#855](https://github.com/pithy-sh/pithy/pull/855) [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy` now ships an MCP server, so an agent can administer your Pithy application through the same scoped, audited control-plane seam the dashboard uses, with its tools discovered from what your Worker composes, on your machine with its own key or in CI with no key at all.

- [#855](https://github.com/pithy-sh/pithy/pull/855) [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45) Thanks [@kingmesal](https://github.com/kingmesal)! - Every control-plane scope now says what kind of operation it is, so a management client can cap what an agent is granted, and a management client or `pithy dashboard connections --principal` can find and revoke everything one person authorized.
- Updated dependencies [[`a0330f0`](https://github.com/pithy-sh/pithy/commit/a0330f072bba28704301326f0b605e76a2fe6278), [`4308d78`](https://github.com/pithy-sh/pithy/commit/4308d78535533b02f25847f5fb46d1b84968605a), [`aa818f4`](https://github.com/pithy-sh/pithy/commit/aa818f4aac8ef6df09a074ff14b7dfc839606694), [`0eb6eab`](https://github.com/pithy-sh/pithy/commit/0eb6eab0df433d420cd95e0d27f0be4a6ec7c582), [`24b1744`](https://github.com/pithy-sh/pithy/commit/24b17441d5dc9e75e123bf2da631aa8e657f1e0e), [`b0bccd8`](https://github.com/pithy-sh/pithy/commit/b0bccd8fbfae8cc5750013341bc102f99afc57fa), [`7a1664c`](https://github.com/pithy-sh/pithy/commit/7a1664c445e6f84fc5ab55c1b30c8ec2e73fe426), [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45), [`204b5d5`](https://github.com/pithy-sh/pithy/commit/204b5d5a8f7a901a65a83eaecc6303196709fcdc), [`f04d818`](https://github.com/pithy-sh/pithy/commit/f04d818b2e498ddfc1b44eac707c51e7044634fb), [`df62262`](https://github.com/pithy-sh/pithy/commit/df622624dac2ad6b004b9e0d429ff1e701db3902), [`feb73e7`](https://github.com/pithy-sh/pithy/commit/feb73e7a55abe40485a689b5904430821e56f0c3), [`26bf2fe`](https://github.com/pithy-sh/pithy/commit/26bf2fed4e26b6c76d60f6c506c41e64ecbf6e0b), [`3a456ed`](https://github.com/pithy-sh/pithy/commit/3a456ed706627141ccfe270da09bcea0299e724d), [`2ca1808`](https://github.com/pithy-sh/pithy/commit/2ca18087e6ceba9cd4cc922df79559f4643f139e), [`97f7306`](https://github.com/pithy-sh/pithy/commit/97f73068fe9db8f2507590ac7c4fe7ef6b9dd16d), [`a51af92`](https://github.com/pithy-sh/pithy/commit/a51af92658b7dd8e3d2c6ef503d1647118240c78), [`13f8764`](https://github.com/pithy-sh/pithy/commit/13f876492403babf162d46207503832d4f61fb59), [`8c0081b`](https://github.com/pithy-sh/pithy/commit/8c0081be974673196052fadc7de1b455bb1bb523), [`6521c97`](https://github.com/pithy-sh/pithy/commit/6521c97975d328dd2fd023e0a378e934348ea4ce), [`3bf6b34`](https://github.com/pithy-sh/pithy/commit/3bf6b3483ee1f6cbf1b8e9cd96f57a557b336ca1), [`10eb7b1`](https://github.com/pithy-sh/pithy/commit/10eb7b1d5e1c61efbce076a31abd3f77021d59a7), [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45), [`1fcd6fb`](https://github.com/pithy-sh/pithy/commit/1fcd6fbae42500854f325c230ae5ea5c71813728), [`acc2f74`](https://github.com/pithy-sh/pithy/commit/acc2f74bdb160ff16ed0edf0bfa1143893bd5f1a)]:
  - @pithy-sh/core@0.14.0
  - @pithy-sh/cloudflare@0.8.0
  - @pithy-sh/secrets@0.6.2
  - @pithy-sh/storage@0.7.0

## 0.6.0

### Minor Changes

- [#809](https://github.com/pithy-sh/pithy/pull/809) [`4ea8960`](https://github.com/pithy-sh/pithy/commit/4ea8960e54418748aea3ac5864ec61c7573ce4a3) Thanks [@kingmesal](https://github.com/kingmesal)! - Suspend, reinstate or delete an organization, with the same window and restore a user gets. A member of other organizations keeps those: the suspended one simply stops being theirs.

### Patch Changes

- Updated dependencies [[`b9d0453`](https://github.com/pithy-sh/pithy/commit/b9d0453e25c61d80eece0d8a08ac9d25c8bbadea), [`4ea8960`](https://github.com/pithy-sh/pithy/commit/4ea8960e54418748aea3ac5864ec61c7573ce4a3), [`afe98cc`](https://github.com/pithy-sh/pithy/commit/afe98cc0686356fe7b5267cbc39ca452df0242b6), [`b576f58`](https://github.com/pithy-sh/pithy/commit/b576f58fcda3962faeae75ec04ec37f8c1947f41)]:
  - @pithy-sh/core@0.13.0
  - @pithy-sh/storage@0.6.0
  - @pithy-sh/cloudflare@0.7.1
  - @pithy-sh/secrets@0.6.1

## 0.5.0

### Minor Changes

- [#803](https://github.com/pithy-sh/pithy/pull/803) [`fc57559`](https://github.com/pithy-sh/pithy/commit/fc5755924da66f7b01c818084d21ff91ae10602c) Thanks [@kingmesal](https://github.com/kingmesal)! - Mark a field `pii`, `phi`, `secret`, or `pci` and it can no longer reach a log, an audit record, or an error detail — the call stops compiling, and `redact` gives you the masked view instead. Declare your classes with `pithy privacy enable` and `console` closes, deploys refuse to ship past it, and your control plane reports exactly which schemas and fields hold what — derived from the running code, so unmarking a field is a change leadership can see. `pithy privacy scan` suggests what to mark. It never decides for you.

### Patch Changes

- Updated dependencies [[`69b84a8`](https://github.com/pithy-sh/pithy/commit/69b84a8d9b9016969ff317825e398a739fb525c3), [`2ec361e`](https://github.com/pithy-sh/pithy/commit/2ec361e9ab36d3f9a2907e0d5ca14d78914e3d3b), [`fc57559`](https://github.com/pithy-sh/pithy/commit/fc5755924da66f7b01c818084d21ff91ae10602c)]:
  - @pithy-sh/core@0.12.0
  - @pithy-sh/secrets@0.6.0
  - @pithy-sh/cloudflare@0.7.0
  - @pithy-sh/storage@0.5.0

## 0.4.0

### Minor Changes

- [#770](https://github.com/pithy-sh/pithy/pull/770) [`dcb2d74`](https://github.com/pithy-sh/pithy/commit/dcb2d74b58a0ec7a6ca706b2608839d10d686862) Thanks [@kingmesal](https://github.com/kingmesal)! - Media assets and stored objects now carry an owner, an organization and a visibility — private, organization or public — so a file is seen only by the people it is meant for, private media is delivered through signed URLs, usage rolls up per user or per team, duplicate detection stays inside the tenant, and an erasure reaches a subject's files. **Breaking:** existing media records become private and system-owned; the `kv` media record store is removed; storage's `defaultVisibility` is now `visibility.default`, and a config still naming the old key is refused; and a public file read from outside its organization, or anonymously, no longer names its `ownerId`.
  
  Security: Four exposures, all live before this. Media's own routes checked only that a caller was signed in, so any user of an application could list, read and delete every other user's media in every organization, and every media delivery URL worked for anyone who held it. Duplicate detection was account-wide with no scope at all, so one tenant could ask whether another held a given file and a near-duplicate scan compared across every tenant's images. No read could be organization-scoped, so a per-user total summed across organizations and disclosed — by a figure that would not reconcile — that a user held an account in another organization. And nothing owned a media record, so a purge or a data-subject export could not enumerate a subject's files: an erasure would report success and leave them behind.

- [#774](https://github.com/pithy-sh/pithy/pull/774) [`6978c6d`](https://github.com/pithy-sh/pithy/commit/6978c6d10dc231a6f0b9fe114902433bc209f031) Thanks [@kingmesal](https://github.com/kingmesal)! - Media now reports what was actually served — images delivered and minutes of video watched, per asset — read from Cloudflare's own analytics and joined to the assets you already have. A deployed application now holds one Cloudflare API token, `runtime`, minted with exactly what its capabilities call. **Breaking:** the secrets manager's own token and media's hand-made Images and Stream token are replaced by it; mint `runtime`, deploy, then revoke the old ones.
  
  Security: No exposure is fixed, and one is widened. A deployed application holds one minted token in place of two or three, one of which an operator built by hand with whatever permissions they picked, and its R2 bundles no longer carry the bootstrap token. That is fewer credentials, not less privilege per Worker: `runtime` is the union of every composed capability's `runtimePermissions`, and every Worker it is bound into holds all of it. With secrets composed, the internet-facing app Worker and the media host now hold Secrets Store Write over the account's flat store, production's master key included; before, only the manager did. The owner accepted that design. `docs/TOKENS.md` states it. A feature's Workers bind no runtime token, so branch code never holds it.

- [#781](https://github.com/pithy-sh/pithy/pull/781) [`8b9c185`](https://github.com/pithy-sh/pithy/commit/8b9c185a6a9ca6f4a0cbfcdb89632cd0091fc65e) Thanks [@kingmesal](https://github.com/kingmesal)! - Name your tiers and say what they buy. Declare each entitlement once — display name, numbered quotas, boolean features — and read an allowance with `quota()` without knowing which plan the caller is on. Shade any number for one customer from the control plane without taking them off their plan, with a reason on the record and a ceiling you set, or grant one subject the whole product with `unrestricted`, which keeps meaning everything as you add more. The kit counts and refuses what it already stores: emails, bytes, media. Or bill by a count your code owns — payments reports it to the store each period, or each day at its peak, and never tries to count your members for you.

- [#775](https://github.com/pithy-sh/pithy/pull/775) [`1fd60e4`](https://github.com/pithy-sh/pithy/commit/1fd60e43b8dc6947e1e12551981924725894f303) Thanks [@kingmesal](https://github.com/kingmesal)! - Turnstile is now readable over the control plane: which widget guards which environment, whether it is a real one or a test key, and how challenges are going.

### Patch Changes

- [#792](https://github.com/pithy-sh/pithy/pull/792) [`e7f84b3`](https://github.com/pithy-sh/pithy/commit/e7f84b35d35c2cab5fbd9429e23bbf9ca6fd3bf7) Thanks [@kingmesal](https://github.com/kingmesal)! - Deprovisioning email, secrets, support, storage, media or testers now deletes the Workflows it provisioned instead of leaving them in the account.

- [#795](https://github.com/pithy-sh/pithy/pull/795) [`66c1a56`](https://github.com/pithy-sh/pithy/commit/66c1a561041a7417a9621273f40d529269ee94ac) Thanks [@kingmesal](https://github.com/kingmesal)! - A missing R2 key pair now points you at the account config, where Pithy reads it, rather than at `.dev.vars`, where it never looked.
- Updated dependencies [[`27d8d53`](https://github.com/pithy-sh/pithy/commit/27d8d5376b755f91496df325815f3239716e4de7), [`68bc375`](https://github.com/pithy-sh/pithy/commit/68bc3754d340acfd495fb8bd28466c27fd5ed1ba), [`5a8fc16`](https://github.com/pithy-sh/pithy/commit/5a8fc166fdfdc0c8a7b157a9b7f76fab2fcee7e6), [`e7f84b3`](https://github.com/pithy-sh/pithy/commit/e7f84b35d35c2cab5fbd9429e23bbf9ca6fd3bf7), [`dcb2d74`](https://github.com/pithy-sh/pithy/commit/dcb2d74b58a0ec7a6ca706b2608839d10d686862), [`f0a13c6`](https://github.com/pithy-sh/pithy/commit/f0a13c65956bf8f58e91c7751362bbcd5c57db04), [`6978c6d`](https://github.com/pithy-sh/pithy/commit/6978c6d10dc231a6f0b9fe114902433bc209f031), [`8b9c185`](https://github.com/pithy-sh/pithy/commit/8b9c185a6a9ca6f4a0cbfcdb89632cd0091fc65e), [`1c9c17d`](https://github.com/pithy-sh/pithy/commit/1c9c17d41cb1661cb86b5ad392bad70f5d786caf), [`fc5ccac`](https://github.com/pithy-sh/pithy/commit/fc5ccac1e8d19689216c8b97db9624bd0e5b6203), [`66c1a56`](https://github.com/pithy-sh/pithy/commit/66c1a561041a7417a9621273f40d529269ee94ac), [`ae158a1`](https://github.com/pithy-sh/pithy/commit/ae158a1e3103577de9f9e3fb55d7727b4851ef54), [`61a99b9`](https://github.com/pithy-sh/pithy/commit/61a99b9457abaf150a4b0603b1ce597d1a72f489), [`e75c46c`](https://github.com/pithy-sh/pithy/commit/e75c46c5cea94b8f9175a68b5027324ba89a8155), [`1f6517f`](https://github.com/pithy-sh/pithy/commit/1f6517f82c431a61edbe05c46ebb2397fd529dd6), [`1fd60e4`](https://github.com/pithy-sh/pithy/commit/1fd60e43b8dc6947e1e12551981924725894f303), [`30c0c5a`](https://github.com/pithy-sh/pithy/commit/30c0c5ab52e89c535f4dd92d64a66320850480b8), [`e79ccba`](https://github.com/pithy-sh/pithy/commit/e79ccbab8a85dc3b51d0ffd13a082563aa548c9b)]:
  - @pithy-sh/cloudflare@0.6.0
  - @pithy-sh/core@0.11.0
  - @pithy-sh/secrets@0.5.0
  - @pithy-sh/storage@0.4.0

## 0.3.0

### Minor Changes

- [#740](https://github.com/pithy-sh/pithy/pull/740) [`2a4e096`](https://github.com/pithy-sh/pithy/commit/2a4e0960fc4d6417f12de30a6b8fe6b7920d16c7) Thanks [@kingmesal](https://github.com/kingmesal)! - Pithy can be built on by an agent team. `/plugin install pithy@pithy` adds one to Claude Code, a server, a web client, a mobile client and a runner, each on the model you choose, and when it finds something the kit cannot do, it files the issue. Every route now has a published OpenAPI contract, so a client in any language calls Pithy the same way.

### Patch Changes

- Updated dependencies [[`831e3f4`](https://github.com/pithy-sh/pithy/commit/831e3f4cf5e336094bf8f24ef74506bfda5f0282), [`2bcc71a`](https://github.com/pithy-sh/pithy/commit/2bcc71a229e96536a734e9db12ea901d58abbbc4), [`2a4e096`](https://github.com/pithy-sh/pithy/commit/2a4e0960fc4d6417f12de30a6b8fe6b7920d16c7), [`9ccb06d`](https://github.com/pithy-sh/pithy/commit/9ccb06d2ccb546ead2cc386dc6d9b5e7bec6a159), [`63dab50`](https://github.com/pithy-sh/pithy/commit/63dab50808d8a18a75bc281e4867e3c78b446bfb), [`c91dfae`](https://github.com/pithy-sh/pithy/commit/c91dfae2a3674835e5f222ac34f32d8976371fef), [`add483b`](https://github.com/pithy-sh/pithy/commit/add483bca549b18ff370f69c7b4308e4fd725727), [`c9606a3`](https://github.com/pithy-sh/pithy/commit/c9606a3bfbc2924a2530470e6676547ffabd8669)]:
  - @pithy-sh/core@0.10.0
  - @pithy-sh/cloudflare@0.5.0
  - @pithy-sh/secrets@0.4.0
  - @pithy-sh/storage@0.3.0

## 0.2.10

### Patch Changes

- Updated dependencies [[`5a9588d`](https://github.com/pithy-sh/pithy/commit/5a9588db35a3c9bcb023f0065cec268238794f9a), [`53b2ec9`](https://github.com/pithy-sh/pithy/commit/53b2ec9cd66f7c54d7d3df82d18c9d41d6cb70f1)]:
  - @pithy-sh/core@0.9.0
  - @pithy-sh/cloudflare@0.4.2
  - @pithy-sh/secrets@0.3.2
  - @pithy-sh/storage@0.2.10

## 0.2.9

### Patch Changes

- Updated dependencies [[`b9c624f`](https://github.com/pithy-sh/pithy/commit/b9c624fa227f23dbc97545a03544ef1af5bba182)]:
  - @pithy-sh/core@0.8.0
  - @pithy-sh/cloudflare@0.4.1
  - @pithy-sh/secrets@0.3.1
  - @pithy-sh/storage@0.2.9

## 0.2.8

### Patch Changes

- Updated dependencies [[`b11d67b`](https://github.com/pithy-sh/pithy/commit/b11d67b4fe97ef0808ee031fcff7f92608370a4c), [`aa8b18a`](https://github.com/pithy-sh/pithy/commit/aa8b18a99f9cb17486d34880e83c9b874f6c202d)]:
  - @pithy-sh/cloudflare@0.4.0
  - @pithy-sh/secrets@0.3.0
  - @pithy-sh/storage@0.2.8

## 0.2.7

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
  - @pithy-sh/secrets@0.2.7
  - @pithy-sh/cloudflare@0.3.1
  - @pithy-sh/storage@0.2.7

## 0.2.6

### Patch Changes

- [#629](https://github.com/pithy-sh/pithy/pull/629) [`0af7119`](https://github.com/pithy-sh/pithy/commit/0af7119842e77db3cf3b45bb982660e502b86313) Thanks [@kingmesal](https://github.com/kingmesal)! - Every capability reports the package that supplies it, beside the version it already reported. `GET /control-plane/manifest` carried a version per capability and no package name, and a version is only actionable joined against a release feed keyed by package — so a client had to derive one from the capability's name. `@pithy-sh/<name>` is right for most capabilities and wrong for the one that matters: the seam is named `controlplane` and ships inside `@pithy-sh/core`, so the guess asked about a package that has never been published, the join came back empty, and empty is indistinguishable from *up to date* for the most frequently released package in the feed. Each capability now sets `package` from its own generated `PACKAGE_NAME`, stamped from its own `package.json` — never derived from `name` by the framework, because a capability name and a package name are different kinds of thing and one package may ship more than one capability. `package` and `version` are null together, which is the adopter's own `app` capability: a name, no package, no version. The field is optional on the wire, so a manifest produced by a Worker deployed before this parses whole and reads as null, and a client falls back to whatever it guessed before rather than losing every pane over one key. A repo-wide gate enumerates the capability packages from the source tree and fails when one declares a package that is not its own `package.json` name, or reads the constant from a sibling. That second half asks where the import lands — it resolves the specifier against the capability's own directory and requires the result to be that package's `src/version.generated` — rather than matching the spellings a well-behaved import has. Matching shape cannot hold this claim: `.` is an ordinary character in a directory name, so a `..` segment is indistinguishable from a descent, and `../../core/src/version.generated` satisfies every pattern written to exclude exactly it.
- Updated dependencies [[`0af7119`](https://github.com/pithy-sh/pithy/commit/0af7119842e77db3cf3b45bb982660e502b86313)]:
  - @pithy-sh/core@0.7.3
  - @pithy-sh/secrets@0.2.6
  - @pithy-sh/storage@0.2.6
  - @pithy-sh/cloudflare@0.3.0

## 0.2.5

### Patch Changes

- [#610](https://github.com/pithy-sh/pithy/pull/610) [`2463acf`](https://github.com/pithy-sh/pithy/commit/2463acf1aa5f8daed37cfbc378fce9edd77afe69) Thanks [@kingmesal](https://github.com/kingmesal)! - A setting with a closed set of values offers them.
  
  `email`'s `theme` and `devDelivery`, `media`'s `recordStore` and `storage`'s `defaultVisibility` are each a `z.enum` in the capability's config and were free text at `pithy add`. Nothing declared the values, so nothing could offer them: the prompt asked for a string, `--set devDelivery=simulater` wrote the typo into `pithy.config.ts`, and the capability refused to load at the next command that read it. All four declare their values now, and a gate holds every manifest option to the enum behind it.
- Updated dependencies [[`2463acf`](https://github.com/pithy-sh/pithy/commit/2463acf1aa5f8daed37cfbc378fce9edd77afe69)]:
  - @pithy-sh/storage@0.2.5

## 0.2.4

### Patch Changes

- [#601](https://github.com/pithy-sh/pithy/pull/601) [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy storage deprovision` and `pithy media deprovision` tear down one named environment.
  
  Both walked every declared environment. `--storage`, run to clear staging's uploads, emptied and deleted production's bucket with it, and `media` took production's `MEDIA` namespace too. Nothing asked, and there was no way to name one environment.
  
  - **`--env` is required.** No default, no "all". With none, or one the project does not declare, it refuses before any credential is read and lists the environments it could act on. The same refusal `pithy secrets deprovision` gives, from the same function, now in `@pithy-sh/secrets`' `scope`.
  - **Only that environment's worker comes down.** Its bucket, and for media its namespace, go only with `--storage`.
  - **`--json` carries `env`.** `secrets deprovision` emits the same key rather than `environment`, so three teardowns and the eight commands that already said `env` agree.
  
  The gate on D1 deletes now sees a delete made through `pithy feature destroy`'s provisioners, not only one that spells `deleteDatabase`. `feature destroy` itself still deletes a feature's own `SECRETS` and `EMAIL_SUPPRESSIONS` without a count, deliberately, and `docs/commands/feature.md` says so.
- Updated dependencies [[`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`32186ff`](https://github.com/pithy-sh/pithy/commit/32186ff9efe385665496f1ecafe315f4e248ae3a)]:
  - @pithy-sh/core@0.7.0
  - @pithy-sh/secrets@0.2.4
  - @pithy-sh/cloudflare@0.3.0
  - @pithy-sh/storage@0.2.4

## 0.2.3

### Patch Changes

- [#576](https://github.com/pithy-sh/pithy/pull/576) [`7d9a7c4`](https://github.com/pithy-sh/pithy/commit/7d9a7c48e26dffd9d1062af0b743049b967e78e1) Thanks [@kingmesal](https://github.com/kingmesal)! - A release now publishes what it built.
  
  `release:local` never ran a build. It versioned the packages and published whatever `dist/` was lying in the checkout, so the 2026-09-14 release put twenty-two packages of weeks-old compiled code on npm under fresh version numbers — and `@pithy-sh/organization`, never built in that checkout at all, with no `dist/` and every deep import resolving to nothing.
  
  This is those twenty-two, republished from a build. Nothing in the source changed; the artifact did.
  
  The release builds now, after the bump and before the publish, and packs every tarball through the gate CI already ran. `packFaults` gains the one question a tarball can answer about how old its build is: the version compiled into `dist/version.generated.js` must be the version being published.
- Updated dependencies [[`7d9a7c4`](https://github.com/pithy-sh/pithy/commit/7d9a7c48e26dffd9d1062af0b743049b967e78e1)]:
  - @pithy-sh/cloudflare@0.2.3
  - @pithy-sh/core@0.6.1
  - @pithy-sh/secrets@0.2.3
  - @pithy-sh/storage@0.2.3

## 0.2.2

### Patch Changes

- Updated dependencies [[`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2), [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2), [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2), [`afc4235`](https://github.com/pithy-sh/pithy/commit/afc4235968d9d6b31470a356da1a95936a6fe98c), [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2)]:
  - @pithy-sh/core@0.6.0
  - @pithy-sh/secrets@0.2.2
  - @pithy-sh/cloudflare@0.2.2
  - @pithy-sh/storage@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies [[`0657549`](https://github.com/pithy-sh/pithy/commit/0657549d250a2f97c591d7ab1336f0e019d72831)]:
  - @pithy-sh/core@0.5.0
  - @pithy-sh/cloudflare@0.2.1
  - @pithy-sh/secrets@0.2.1
  - @pithy-sh/storage@0.2.1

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

- Updated dependencies [[`caab3fa`](https://github.com/pithy-sh/pithy/commit/caab3fab1c08b7f4b8f515c03d7d58e08e4f7bae), [`3e55d2f`](https://github.com/pithy-sh/pithy/commit/3e55d2f467527c5f329b47e81c3d150c701feef9), [`3e55d2f`](https://github.com/pithy-sh/pithy/commit/3e55d2f467527c5f329b47e81c3d150c701feef9)]:
  - @pithy-sh/core@0.4.0
  - @pithy-sh/cloudflare@0.2.0
  - @pithy-sh/secrets@0.2.0
  - @pithy-sh/storage@0.2.0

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
- Updated dependencies [[`231b726`](https://github.com/pithy-sh/pithy/commit/231b72603b284c139e00eab92a52af34a7e86bd3), [`231b726`](https://github.com/pithy-sh/pithy/commit/231b72603b284c139e00eab92a52af34a7e86bd3)]:
  - @pithy-sh/cloudflare@0.1.7
  - @pithy-sh/core@0.3.1
  - @pithy-sh/secrets@0.1.7

## 0.1.6

### Patch Changes

- [#531](https://github.com/pithy-sh/pithy/pull/531) [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5) Thanks [@kingmesal](https://github.com/kingmesal)! - Capability provisioning skips an environment that has no app database, and says which and why.
  
  `pithy email provision` loaded every declared environment and threw on the first whose app `DB` binding had no `database_id`. So a deliberately staging-only bring-up failed part way through, naming production — after the suppression database and staging's worker already existed. The operator then had to work out from the Cloudflare account what had happened, and the remedy the refusal named was to provision production, which is not what they were doing.
  
  Six commands carried that closure, copied word for word: `email`, `media`, `payments`, `storage`, `support`, `testers`. They are one call to `environmentReadiness` now, made once from one read, before anything is created — and that read is of **the app worker's** `wrangler.jsonc` in all six. Four of them read `<root>/wrangler.jsonc`, a file a Pithy project has never had: every deployable Worker lives in `apps/<name>/` with its own config, and there is no root Worker. So `pithy media`, `payments`, `storage` and `testers` each died on a missing file before reaching the partition, the skip, the report or the exit code. They resolve the Worker the way `email` and `support` already did, and each takes the same `--worker` flag for a project that has several. The Workflow bindings `payments`, `storage` and `testers` write on the way out — `PAYMENTS_RECONCILE`, the storage sweep, `TESTERS_DAILY` — land in that same file rather than in a root config nothing loads. An id that is present but empty counts as unprovisioned, because `""` is what a half-written `wrangler.jsonc` holds. An unready environment is **skipped** — never fatal — and every skip names why and the command that resolves it, in text and in `--json` alike. A skip is the third outcome and never renders as a success, because a report that cannot tell *deployed* from *skipped* cannot answer *did production get its email worker*.
  
  `pithy vector` had the same root-file defect and none of the fan-out, so it needed the routing correction and not the skip. It read `<root>/wrangler.jsonc` three times — the app database id, the `VECTOR_PROVISIONED` drift record, and the `vectorize` and `workflows` bindings — so every subcommand was unusable in every scaffolded project, and it died on a raw `ENOENT` rather than on a `PithyError` naming the remedy. All three now resolve the app Worker and take `--worker`. The refusal stays a refusal: every `pithy vector` subcommand takes a required `--env`, so there is one environment for it to be about and nothing to skip past. The rule that keeps it true is quantified over the whole commands directory now — **no command reads a `wrangler.jsonc` at the project root** — rather than over the six, which is how `vector`'s exclusion from the skip was read as an exclusion from the routing.
  
  That refusal is a *preflight* now, which is what the documentation always said it was and what the code never did. It lived in the closure the provisioner calls from `deployWorker` — the last step — so `pithy vector provision` refused after the index and every metadata index on it had been created, and `pithy vector reset --env prod` refused after the production index had been **deleted and rebuilt empty**. A reset confirmation authorizes a reset, not a half of one, and `--confirm-reset` is no substitute for the order being right. The app database id is read where the project name and the credentials are read, before a single Cloudflare call, so a refused run creates nothing, deletes nothing and starts nothing. `reprocess` never ran the check at all — it deploys nothing, so the closure was never called and an unready environment reached Workflow dispatch; it is gated on the same read now, which refuses only environments whose dispatch would have failed anyway, and refuses them by naming the Worker and the remedy rather than by way of a Cloudflare 404. The assertion that holds it is the call log of a recording Cloudflare double, not an exit code: the old code exited 1 too, having already deleted the index. One more refusal moved with it — an index name that will not fit Vectorize's 64 is computed for every configured index before the first create or delete, so one unnameable index no longer costs the ones ahead of it in the config their vectors.
  
  Project-global resources are still created on the first run however many environments skip: the email suppression database and the support bucket are one per project and must not wait for production. The two Email Routing rules now wait for the first host instead — a rule made over a run that deployed nothing starts delivering real mail to a handler that is not there.
  
  Exit codes say what happened. Zero when at least one environment was provisioned, whatever else was skipped; **non-zero when every environment was skipped**, naming each, because reporting success for a run that did nothing is the failure mode this change would otherwise introduce. Under `--json` the per-environment line is written to stdout first, so the structure survives the refusal that follows it on stderr.
  
  `pithy secrets provision` is untouched and stays that way. It creates each environment's database rather than reading one, and it is step 1 of any bring-up — a regression test pins that it still spans every declared environment, with no readiness input and no skip field.

- [#531](https://github.com/pithy-sh/pithy/pull/531) [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy secrets create` asks a `json` secret one field at a time, instead of one blind blob.
  
  It prompted once, masked, for a whole JSON document — brackets and all, unseen, with no feedback until the last character and then `Secret 'payments-provider-credentials' is not valid JSON.` It landed hardest on the credentials nothing can mint: a payment rail's keys, an OAuth client secret, taken by a human from somebody else's console and entered once.
  
  On a terminal the registry entry's schema is now walked and each field asked for on its own, using that field's own `.describe()` as the question. Every field is masked, with no exceptions — these values arrive by paste, so masking costs an operator nothing they were going to use. What the answers assemble into goes through `validateSecretValue` like any other value: one parse gate, unmoved.
  
  Which blocks of a bundle get asked for is the capability's answer, not the CLI's guess. `PaymentsProviderCredentials` is five optional rail blocks and only `pithy.config.ts` knows which two are on, so `payments()` states it on the new `Capability.secretBranches` seam and the CLI reads it. One configured rail is named and asked for; several become a checkbox of exactly those; a rail that is off is never offered and never written. The keys happen to match the toggles one-for-one today, and matching them by name would have been right by luck.
  
  Piped input is untouched: one whole JSON document, byte for byte, because that is what CI and agents send. A schema the walk cannot render falls back to the single prompt — refusing to ask is fine, guessing a shape is not.
  
  Three things a per-field prompt has to get right, and it now does. **A field is asked for on its own line only once somebody has said it fits on one.** A masked prompt truncates a longer paste to a single line — the first if your terminal sends carriage returns, the last if it sends newlines, both measured against the real prompt under a real pty — and the surviving fragment satisfies `z.string().min(1)`, so the corrupt bundle passes validation and surfaces as a signature that never verifies. So every string field of every `json` secret now declares itself, `.meta({ multiline: true })` or `.meta({ multiline: false })`, and a repo-wide test fails any field in the kit that has not. Apple's and Google's private keys say they span lines; a secret with one among the blocks you configured is asked for as a single JSON document instead. **A field that has said nothing is treated exactly the same way** — in your own registry that is what keeps a value nobody classified out of a single-line prompt. A field marked single-line and handed a PEM anyway is refused at the prompt, by name. **An update says what it replaces every time**, not only when a checkbox renders: the value is sealed under a master key the CLI cannot read, so a block for a rail you switched off is dropped by the write — and the project down to one rail, which gets no checkbox, was the case that most needed telling. **And a failed field is named where an operator can read it** — on the problem line, not in `detail`, which reaches no surface at all.
  
  **`pithy secrets` asks two questions about your terminal, and keeps them apart.** *Is a document being piped to me* is stdin's answer and nobody else's — a pipe, a heredoc, a file, with `--json` or without, into a terminal or into a file, all read the same document the same way. *May a prompt be drawn* is stdout's and `--json`'s. One boolean for both is how a multiselect ended up behind a check on stdin alone, and how the first fix for that turned `--json` on a terminal, and any run with output redirected to a file, into a silent unmasked read of the operator's terminal for a credential. Both questions are now named separately, and the case with neither a document nor a way to ask refuses and says how to pipe one, rather than reading the terminal or waiting forever.
  
  `pithy doctor` also names a command that runs, once. A `cf-secrets-store` secret nothing can mint gets a `pithy secrets create` line, and for a **`global`** one that line no longer carries `--env` — a value identical in every environment cannot be narrowed to one, so `pithy secrets create <name> --env prod` was refused by the rule and the adopter got a second complaint instead of a value. That line is now printed **once for the Worker** rather than once per environment: it named every stanza short of the secret in three identical sentences, and an adopter following them in order could run exactly one before `Secret 'X' already exists.` And `pithy secrets provision` is named only for what it actually creates — the values the kit composes and the master key. A `bootstrap` secret of your own is read from its binding and composed by no step, so it gets the `create` line rather than a command that would create nothing for it ([#517](https://github.com/pithy-sh/pithy/issues/517)).

- [#531](https://github.com/pithy-sh/pithy/pull/531) [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5) Thanks [@kingmesal](https://github.com/kingmesal)! - One namer for one bucket: `MEDIA_BUCKET` and `STORAGE_BUCKET` are composed once.
  
  [#513](https://github.com/pithy-sh/pithy/issues/513) gave `BindingSpec` a `resource` field — the `<thing>` segment where it is not the kebabbed binding name — and pointed every writer at it, and left these two out because they are the `resource` half without the `scope` half. So `pithy add` and `pithy provision` went on composing `<project>-<env>-media-bucket` from the binding name while `mediaBucketName` composed `<project>-<env>-media`. Two names for one bucket, which is exactly the property [#513](https://github.com/pithy-sh/pithy/issues/513) exists to remove. `storage` had it identically.
  
  **Both buckets were real, and the objects are in the one the capability names.** `pithy provision --env <env>` created `<project>-<env>-media-bucket` and wrote it into the stanza, so `env.MEDIA_BUCKET` opened it; `pithy media provision` created `<project>-<env>-media` and wrote its name into `media-r2-credentials`, which is the bucket every **presigned** URL addresses. Uploads never pass through the Worker, so they landed in the capability's bucket while a server-side read through the binding in the **app** Worker looked in the other one and found nothing — and `pithy media deprovision --storage` deleted the one holding the objects. The enrichment Worker is the exception that shows the shape: `resolveMediaConfig` binds its `MEDIA_BUCKET` to `<project>-<env>-media` directly, so `workflows/worker.ts`'s `env.MEDIA_BUCKET.get` was reading the right bucket all along. Converging the two points every binding at the bucket the uploads were already going to.
  
  The manifests state it now — `"resource": "media"` and `"resource": "storage"` — so `pithy add` proposes that name and `pithy provision` creates and binds it. Each capability's namer already composed the same string and still does, through its own `resourceNames(project).env(env).r2(…)` call; the manifest line and the namer are two statements of one fact, held to each other by `ci/bindingResourceNames.test.ts`, which compares every provisionable binding in every shipped manifest against the function that names it at a four-character project name and at the longest one a config may declare. That gate carried an exemption row for each of these. Both are deleted, and it now has none.
  
  **The binding keeps `_BUCKET` and the resource drops `-bucket`, deliberately.** A binding is read in a Worker as `env.MEDIA_BUCKET`, and the suffix is what says which kind of thing it is at the point of use. A resource name already carries its kind, because `r2` is the namespace it was composed for — so the suffix repeats it, and `docs/NAMING.md` has advertised the short form to adopters all along. Renaming the *binding* instead was considered and rejected under [#513](https://github.com/pithy-sh/pithy/issues/513): `SUPPORT_BUCKET` appears as a key in an adopter's `declinedBindings`, which a rename would silently un-decline.
  
  **Rollout, for a project that already has both buckets.** Not a hazard, but worth doing in order. `@pithy-sh/storage`'s sweep Workflow deletes on a cron, and it is already guarded twice over: candidates are filtered by `isDerivedObjectKey`, a prefix test on keys the capability minted itself — its docstring says the sweep uses it "to leave a co-tenant's objects alone" — and anything carrying a `pithy_storage_objects` row in a quota-counted status is skipped as claimed. So an adopter's own objects and any other capability's are untouched by construction. The narrow case the rename opens is storage's *own* derived objects sitting in the abandoned bucket, whose rows were written under the other name: those read as unclaimed. `StorageSweepParams.dryRun` exists for exactly this — run one dry sweep after the rename and before the first live one, and check what it would have deleted. There are no adopters on this path today, so the exposure is theoretical; recorded so the order is deliberate rather than lucky.
  
  **Media has a second one, and it is the sharper half: objects the rename turns into permanent orphans.** Media's delete goes through `env.MEDIA_BUCKET`, which before this change opened `<project>-<env>-media-bucket` — the empty bucket. So an **R2-backed** media delete removed the `pithy_media_assets` row and was a no-op against the object, which was sitting in `<project>-<env>-media` all along, put there by a presigned upload. Only that branch: `media/src/storage/storage.ts` returns early for `cf-images` and `cf-stream`, which delete through their own APIs and always worked. Converging the binding fixes deletes from here on and does nothing for those: the row that named them is gone, so nothing in `media` will ever reach them again, and unlike `storage` there is no sweep to find them. They are billable bytes nobody can enumerate through the kit.
  
  Any project that deleted an R2-backed media record before this release should list `<project>-<env>-media` over R2's S3 endpoint and reconcile it against `pithy_media_assets` before the rename, while the row set is still the one those objects were written under — a key with no row is a deleted record's object, and deleting it is safe. After the rename the same reconciliation still works; it just no longer has a moment where the two halves were written by the same version. `pithy media deprovision --storage` deleted the bucket holding the objects, which is the other half of this and is fixed by the same convergence.
- Updated dependencies [[`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5)]:
  - @pithy-sh/storage@0.1.6
  - @pithy-sh/core@0.3.0
  - @pithy-sh/secrets@0.1.6
  - @pithy-sh/cloudflare@0.1.6

## 0.1.5

### Patch Changes

- Updated dependencies [[`ac4db92`](https://github.com/pithy-sh/pithy/commit/ac4db92f6549c57c88b68d68eccaa552480ec437)]:
  - @pithy-sh/core@0.2.0
  - @pithy-sh/cloudflare@0.1.5
  - @pithy-sh/secrets@0.1.5
  - @pithy-sh/storage@0.1.5

## 0.1.4

### Patch Changes

- [`1b3a116`](https://github.com/pithy-sh/pithy/commit/1b3a116e2f21d9c80fa1e494270205f7f8224c2c) Thanks [@kingmesal](https://github.com/kingmesal)! - Every distributed file carries its SPDX notice.
  
  The source stamper has always run on `src`. Nothing stamped what is built from it — tsdown drops a file's leading comment on emit, and `tsc --emitDeclarationOnly` drops one that is not attached to a declaration — so the `.js` and `.d.ts` an adopter actually opens carried no notice while every source file did. The tarballs have always shipped `LICENSE` and declared a license, so nothing was ever unlicensed; what was missing is the notice on the artifact.
  
  Both halves are stamped now, from **the package's own declared license**, through the same `buildHeader` that writes source. `@pithy-sh/audit` is `FSL-1.1-MIT`, so this is not a formality: a notice fixed at MIT would have put the wrong terms on its compiled output while its source read correctly.
  
  `bun run verify-published` refuses a tarball shipping a `dist` file without one.
  
  No code changed in this release for most of these packages — the bytes differ only by the two comment lines at the top of each built file.
- Updated dependencies [[`82bb9a0`](https://github.com/pithy-sh/pithy/commit/82bb9a0ce3a70ac0f66cc86d8b7bae64f9a3109e), [`509d921`](https://github.com/pithy-sh/pithy/commit/509d921580b6630d27a7534f29206e8e8a4d3678), [`1b3a116`](https://github.com/pithy-sh/pithy/commit/1b3a116e2f21d9c80fa1e494270205f7f8224c2c)]:
  - @pithy-sh/core@0.1.5
  - @pithy-sh/cloudflare@0.1.4
  - @pithy-sh/secrets@0.1.4
  - @pithy-sh/storage@0.1.4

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
  - @pithy-sh/cloudflare@0.1.3
  - @pithy-sh/core@0.1.3
  - @pithy-sh/secrets@0.1.3
  - @pithy-sh/storage@0.1.3

## 0.1.2

### Patch Changes

- [`b8673f3`](https://github.com/pithy-sh/pithy/commit/b8673f3a08377ecaff9f43aad600d6aae0660ef4) Thanks [@kingmesal](https://github.com/kingmesal)! - Every package installs from npm. Twenty of them did not.
  
  `0.1.0` and `0.1.1` published their dependencies on sibling packages as `workspace:*`. That is a Bun, pnpm and yarn convention, and **npm does not implement it** — measured both ways, `npm pack` leaves it verbatim from the package directory and from the repository root with `-w`. Changesets publishes through `npm publish`, so the range reached the registry unrewritten and no resolver could do anything with it. `bun add @pithy-sh/cli` failed before installing anything. Only `core` and `ui-react` worked, because they depend on no sibling.
  
  Internal dependencies now carry a concrete range, which Changesets already maintains across releases, and which still resolves to the workspace locally — a package's siblings link exactly as before.
  
  **Nothing in this repository could have caught it.** Every test here runs inside the workspace, where `workspace:*` resolves perfectly; the range is only wrong once it leaves. So the check moved to where the evidence is: `verify-published` now extracts the manifest from a real tarball rather than reading the one on disk, and fails on a workspace range in anything a consumer installs. A devDependency keeps it, because a consumer never installs one.
- Updated dependencies [[`b8673f3`](https://github.com/pithy-sh/pithy/commit/b8673f3a08377ecaff9f43aad600d6aae0660ef4)]:
  - @pithy-sh/cloudflare@0.1.2
  - @pithy-sh/core@0.1.2
  - @pithy-sh/secrets@0.1.2
  - @pithy-sh/storage@0.1.2

## 0.1.1

### Patch Changes

- [`dfda7b2`](https://github.com/pithy-sh/pithy/commit/dfda7b25c897f3fe30ad7d498dde1216a25edc09) Thanks [@kingmesal](https://github.com/kingmesal)! - Released from CI, with provenance.
  
  Every package's first release was cut from a laptop, and a laptop has no OIDC identity to attest with — so `0.1.0` carries no provenance. This one is built and published by the release workflow over npm trusted publishing, so `npm audit signatures` can verify each tarball came from this repository, from `main`, from the workflow that claims it.
  
  No code changed. The difference is what an adopter can prove about what they installed.
- Updated dependencies [[`dfda7b2`](https://github.com/pithy-sh/pithy/commit/dfda7b25c897f3fe30ad7d498dde1216a25edc09)]:
  - @pithy-sh/cloudflare@0.1.1
  - @pithy-sh/core@0.1.1
  - @pithy-sh/secrets@0.1.1
  - @pithy-sh/storage@0.1.1

## 0.1.0

### Minor Changes

- [#254](https://github.com/pithy-sh/pithy/pull/254) [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729) Thanks [@kingmesal](https://github.com/kingmesal)! - A project declares which environments it has, and three parts of the CLI stop guessing.
  
  Nothing said. The set existed only as `env.<name>` stanzas in each Worker's `wrangler.jsonc` — per Worker, so two Workers in one project could disagree with nothing reconciling them — while `ManagedEnvironment` held a closed enum of `staging` and `prod` and `seed.productionEnvironments` invited a project to name a third. An adopter adding `env.live` got `pithy migrate --env live` working, `<project>-live-db` created, and `pithy secrets provision` skipping it: no master key, no manager, no store entry, silently, until the first request.
  
  The root `pithy.config.ts` now carries `environments`, defaulting to `["staging", "prod"]`. `pithy init` asks with that default — one keypress for the common case, and no line written into the config, because a declaration that repeats the default says nothing. A non-interactive `init` takes the default and is byte-for-byte what it always was. The list is ordered, least-production first: that is the order provisioning walks, and the last entry is the one a `global` account-level secret is written through, which used to be the literal `prod` even for a project that had none. `dev` cannot be declared — it is local, it is the top-level wrangler stanza, and it always exists. `global` stays reserved.
  
  **Declared and managed are one set, deliberately.** `ManagedEnvironment` is no longer a closed enum; it is the declaration. The cost is named rather than hidden: everything that iterates the set multiplies with it, and the largest item is a manager Worker per environment with its own rotation cron, so a project declaring five environments gets five managers. The alternative — a second, smaller "but only these are managed" list — is the bug restated, because an environment that deploys and is not managed is one whose secrets have no master key, which is exactly the silence `live` was already in. So declaring an environment is what costs a manager, and that is the one decision, in the one place `pithy doctor` can see it.
  
  `--env` refuses an environment the project does not declare, by name, listing the ones it does. `pithy init` and `pithy worker add` generate each Worker's `env.<name>` stanzas from the declaration rather than a hardcoded pair, with their binding arrays empty — a stanza that asserts nothing is the honest shape, and an existing project's scaffolded stanzas keep working untouched.
  
  **A fresh `init` still writes those stanzas**, and that is a decision with a reason in the source. `pithy add <capability>` writes bindings into the stanzas that exist and creates none, so a project scaffolded without them would have its very next `pithy add auth` bind `dev` alone and leave staging and prod silently unbound — a worse silence than the one this closes. Provisioning owning the stanza is right and is the follow-on work.
  
  `pithy doctor` gains an `Environments:` block and an `environments` key in `--json`. It reports a Worker whose stanzas disagree with the declaration, and — separately, because the remedies are opposite — a declaration changed **after** provisioning: an undeclared stanza still carrying resource ids. That one is never applied. `<project>-<env>-<thing>` is recomputed and never stored, so changing an environment name does not rename a database; it orphans it, exactly as renaming `name` does. The report names the ids and stops. A stanza whose bindings carry no ids is read as not provisioned rather than as broken.

- [#76](https://github.com/pithy-sh/pithy/pull/76) [`dd224b1`](https://github.com/pithy-sh/pithy/commit/dd224b1aeffcb0bc9b0c105015acc5b460817d94) Thanks [@kingmesal](https://github.com/kingmesal)! - New package: `@pithy-sh/storage` — general file storage in your own R2 bucket, with an owner, a quota, and a link you can take back. Uploads never proxy through the Worker: the client PUTs straight to a presigned URL, and anything past 100 MiB becomes resumable parts, so a 40 GiB file costs one request and not one byte of transfer. Downloads deliberately do stream through it, because a presigned GET is bearer-equivalent the moment it leaves your process — it cannot be re-authorized per request, cannot be revoked, and cannot carry a `Content-Disposition` you chose. So `GET /storage/:id` is a real request with `Range`, `If-None-Match`, `ETag` and 206/304/416 handled properly, and `GET /storage/:id/url` is the throughput escape hatch for callers who would rather have the bandwidth than the control. Those bytes are a user's and that origin is yours, so the serve path treats every object as hostile: `nosniff` and `default-src 'none'; sandbox` on every response, an active type (HTML, SVG, anything `+xml`, script) forced to `application/octet-stream` and `attachment` whatever was stored, and a `Content-Disposition` the server derives rather than replays. A declared `contentType` is a hint either way — a presigned PUT cannot sign one, so completion reads the type back from R2 and records that instead. Keys are server-derived `obj/<uuid>` and never appear in a response; the client supplies a logical path, and that path is what gets stored, indexed, and listed by prefix — so there is no traversal, no collision, and no contention on R2's one-write-per-second-per-key limit. A share link is a row rather than a signature, which is the only way "take it back" can exist; a withdrawn link answers `storage/share_revoked` and one that aged out answers `storage/share_expired`, because one is worth asking about and the other is worth re-requesting. Quotas count uploads still in flight, since a check that only counted completed ones would let ten concurrent 1 GiB uploads all pass a 1 GiB limit. A daily Workflow reconciles both directions of divergence between the bucket and the table — rows holding a reservation for bytes that never arrived, and bytes nobody is billed for — and it is a dispatch target as well as a cron, because a sweep you cannot run on demand cannot be tested in staging. The `ObjectStore` seam it is built on imports no D1, no route, and no storage config, so a second capability points it at its own bucket under its own credential name and inherits none of storage's tables or key policy. `@pithy-sh/media` is that second capability, today: its presigned uploads and downloads run through this seam against `MEDIA_BUCKET` under `media-r2-credentials`, so media builds no R2 client and never handles an R2 key pair — its reads and deletes stay on the bucket binding, where a credential would buy nothing. That split moves the R2 pair out of `media-storage-credentials`, which now carries only the Images and Stream token, and into a new per-environment `media-r2-credentials` declared through storage's `r2CredentialsRegistry` factory — one factory, so every declaration of a name agrees on every axis, which is what `aggregateSecretRegistries` demands before two capabilities may share one. `pithy media provision` writes both, and takes an `--r2-api-token` for the token that rides alongside the key pair. Re-run it after upgrading; it is idempotent, and a worker reading the old single secret has nothing to presign with. `pithy storage provision` creates the buckets, writes the credentials, and deploys the sweep worker; `pithy add` still touches no Cloudflare account. The R2 S3 access-key pair is supplied by the operator — Cloudflare exposes no API for minting one, and the manifest says so rather than promising otherwise. `pithy storage deprovision --storage` and `pithy media deprovision --storage` empty the bucket before deleting it — aborting any multipart upload left in flight, then draining every key — because R2 refuses to delete a bucket that is not empty, which is every bucket anyone has actually used; emptying one is an S3 operation, so both take the same key pair `provision` did, and both resolve it before a single worker comes down.

- [#64](https://github.com/pithy-sh/pithy/pull/64) [`892b199`](https://github.com/pithy-sh/pithy/commit/892b199a9e86d7c1501776407b6ad5f17ae62bc8) Thanks [@kingmesal](https://github.com/kingmesal)! - New package: `@pithy-sh/media` — store, track, and enrich media on the adopter's own Cloudflare account. Images (R2 or Cloudflare Images), video (R2 or Cloudflare Stream), audio and documents (R2). Config picks the backend per type; the package owns direct-upload URL minting, the record model, migrations, routes, and the enrichment Workflows. Bytes never proxy through the Worker. Opt-in AI enrichment writes alt text and captions (LLaVA), transcriptions (Whisper, with HLS batching for video), and extracted document text (toMarkdown for pdf/doc/docx only) — each model a config parameter. Records live in D1 by default (derived text is queryable) or KV; in KV mode, `kvMetadata` fields ride on the list-time metadata so list views render without per-value reads. A media record is adopter-extensible: one Zod `extend` schema becomes real D1 columns or a validated KV value. Duplicate detection (`sha256` exact + perceptual hash) always runs against a dedicated D1 hash table, so it works in both record modes. Consumer URL builders (`mediaUrl`, `buildImageUrl`, Stream URLs) turn a record into a client-loadable URL. Every route declares a verification strategy and is auth-gated; runtime throws `media/*` errors.

- [#83](https://github.com/pithy-sh/pithy/pull/83) [`b84ec9e`](https://github.com/pithy-sh/pithy/commit/b84ec9ec2b785d4756067f6fdc8c4780bf978e1e) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy ui add react` scaffolds a React 19 front end into a Worker and wires it end to end — HMR against real bindings in dev, one origin in production, and passwordless sign-in already working when auth is composed. Every route Pithy provides now declares its params, query, and body on the route itself, validated by one mechanism.
  
  Two edges change what a caller sees. Free-form params — `userId`, invite `id`, room `code`, media and session ids, email tokens — are now shape-checked and can answer 400 where they previously reached a store. And a validator on the route line runs before the handler, so a request that is both malformed and unresolvable now returns 400 where it used to return the domain's 404.
  
  One more is a behavior change worth knowing about: a **repeated** query parameter is now a 400 on any validated query. `?window=a&window=b` previously resolved to one value silently; `@hono/zod-validator`'s `query` target hands the schema an array, which a scalar field rejects.
  
  Two more become correct rather than merely different. A body Hono cannot parse at all is now a 400 instead of a 500. And `turnstile()` reads the response token off a clone of the request, so a request that passes the humanity check still reaches the handler behind it — previously the gate consumed the body and only worked when it denied.

- [#100](https://github.com/pithy-sh/pithy/pull/100) [`0bb29e2`](https://github.com/pithy-sh/pithy/commit/0bb29e26617e3003ea1229415b623e0bb658f205) Thanks [@kingmesal](https://github.com/kingmesal)! - Every resource, secret, and token Pithy provisions is now named for your project, so two projects in one Cloudflare account can never quietly share — or destroy — each other's data.

### Patch Changes

- [#277](https://github.com/pithy-sh/pithy/pull/277) [`656ef39`](https://github.com/pithy-sh/pithy/commit/656ef39ec81bcba09197ed02c0186f44b09fe502) Thanks [@kingmesal](https://github.com/kingmesal)! - A capability's schema is one migration, not a chain.
  
  Nothing here has been published — every package is `0.0.0`, `npm view @pithy-sh/core version` is a 404, and the one adopter recreates its dev database in two minutes. A chain buys exactly one thing: walking a database that already holds rows from an old shape to a new one. There is no such database, so the three `0002`s were steps from a shape that never ran to a shape that never shipped, each carrying a second `down` and a second test suite for a history nobody will replay.
  
  `audit`, `media` and `payments` now each carry their whole schema in one migration. The resulting schema is byte-identical to what the chain produced — `CREATE TABLE` text, column ordinals, every index and its column order, read back out of a real D1 before and after. Every assertion the deleted tests made is made against the merged migration, including the tenant column reading back as `null` when nobody states one, and each `down` is tested against a populated database rather than an empty one.
  
  `media`'s migration is parameterized rather than chained: it creates the dedup hash table in both record-store modes and the record table only for `recordStore: 'd1'`, which is what the second migration used to select. Its adopter extension columns are now `0002_extend`, matching what they were always documented as.
  
  `packages/cli/src/migrations/oneMigration.test.ts` states the rule as an invariant — every authored migration numbered `0001`, and no more migrations than a package declares databases — so `@pithy-sh/email`'s legitimate pair of `0001`s passes structurally rather than as a named exception. It skips any package that has been released, and goes quiet on its own the day the first version is cut. `CONTRIBUTING.md` §Migrations says why the rule is safe today and what replaces it after that.
  
  A dev database migrated before this lands has the old keys in its ledger. Recreate it, or `pithy migrate --rollback` first.

- [`704f8fa`](https://github.com/pithy-sh/pithy/commit/704f8faf6e94aafe115df7d74ac34b1f868b211f) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy upgrade` counted bindings it had not written, and `pithy doctor` was right to disagree.
  
  Run in sequence, seconds apart, against one tree: `upgrade` said `payments: added 3 bindings` and `git diff apps/board/wrangler.jsonc` showed none of them. `doctor` still reported `PAYMENTS_RECONCILE (workflow) missing from wrangler.jsonc`. Two commands of one CLI disagreeing about a file one of them had just edited, with the failing direction the dangerous one: `upgrade` says done, so a reasonable person deploys a Worker whose reconciliation Workflow has no binding, and finds out at runtime.
  
  Two causes, both fixed at the thing rather than the call site.
  
  **Six capabilities derived their Workflow bindings with `Object.values`, and the job is the map key.** `payments`, `storage`, `support`, `vector`, `testers` and `media` each carried the same four lines, and `createBackend` carried them a seventh time. Dropping `job` and `className` is not cosmetic: the CLI composes a `workflows` entry's deployed name from the job and its `class_name` from the class, refuses to write a partial one because wrangler rejects it, and had no way to say so. `workflowBindings` in `@pithy-sh/core/src/workflow/bindings` is now the one derivation, `Object.entries` where it belongs, and every producer routes through it.
  
  **And the report came from the plan.** `applyBindings` recorded what it *intended* the moment it touched a capability. `appendBinding` now returns what happened — written, present, unsupported, or skipped with a reason — and `upgrade` reports off that. A binding it could not write gets a line of its own, named:
  
  ```
  payments: PAYMENTS_RECONCILE (workflow) not written for dev — PAYMENTS_RECONCILE declares no job.
  ```
  
  The gate that should have caught this was green and structurally unable to fail: it checked workflow bindings for `job` and `className` over `requiredBindings.filter((b) => !b.optional)`, and every affected binding was optional. `optional` answers whether the app may boot without the binding. It says nothing about whether the entry is derivable offline, which is the question that gate asks. It now asks it of every workflow binding, and a sweep over the shipped manifests holds `upgrade`'s report to the file it wrote and to the plan `doctor` reads afterwards.

- [`1cf67d1`](https://github.com/pithy-sh/pithy/commit/1cf67d1a8f6e94be70643d6e3c4779eb0913612c) Thanks [@kingmesal](https://github.com/kingmesal)! - A key is not a field, and four capabilities could not go red.
  
  **Degrading a record key merges it.** `needs` is keyed by issuer, and [#324](https://github.com/pithy-sh/pithy/issues/324) gave the key the field's rule — `SecretIssuer.catch("other")`. On a field that rewrite is a rename and costs nothing; on a key it is a silent merge. Keyed that way, `{ vercel: ["deployments:write"], netlify: ["sites:write"] }` parsed to `{ other: ["sites:write"] }`: vercel's requirement gone, the parse successful, nothing anywhere reporting it. Requirements lost without a word are worse than a manifest that refuses to parse, because a refusal is visible. The key now keeps the name it was written with, held to the shape of a name, and a client that only knows the closed set narrows it with `SecretIssuer.safeParse` where it renders — the same answer it used to be handed, with the scopes still beside it and a second unknown issuer still a second entry.
  
  **The gate that filtered itself green was replaced in three capabilities by no gate in four.** Payments, storage, media and turnstile had no manifest↔registry test at all, and `@pithy-sh/secrets` had one over the capability's registry and none over the manager Worker's — so its Cloudflare account token declared both axes correctly and reached no client. Five of thirteen kit secrets declared neither origin nor rotation. All thirteen declare both now: the payment rails' bundle is obtained from four consoles and replaced by a human, R2 access-key pairs are made at Cloudflare and remade there because no API mints one, media's Images and Stream token and turnstile's widget secret are obtained from Cloudflare and rolled by Cloudflare's own API. Each capability states the invariant — every registry entry appears in the manifest, and says where it comes from and how it is replaced — and each was watched failing: an entry declaring neither axis was planted in all five, and all five went red naming it.

- [`1943dc4`](https://github.com/pithy-sh/pithy/commit/1943dc442ce72a081158b65d4053707b668e7d67) Thanks [@kingmesal](https://github.com/kingmesal)! - Classify the remaining seven Workflows, and empty the backlog [#338](https://github.com/pithy-sh/pithy/issues/338) left behind.
  
  `classifiedSteps` has been the seam since [#338](https://github.com/pithy-sh/pithy/issues/338), and two of the nine Workflows this kit ships used it. The other seven inherited the platform default — retry everything — so a closed cohort, a board whose CRON will not parse, a model pinned to the wrong dimensions and a media record that no longer exists were each backed off and re-driven as though the answer might change. Every one of them now states its own classification, in one file per capability, as a `code → reason` record: the argument for each retryable code is written down rather than implied by a throw site, which is what makes the decision reviewable.
  
  Three of the seven retry nothing of their own, and that is the finding rather than an omission. Leaderboard's refresh, storage's sweep and testers' daily pass talk to D1 and to nothing else; core answers for D1 through `withD1Retry`, the cron is the outer retry, and each is idempotent — so a run that fails costs one interval and the next fire does the whole job. Their empty records are asserted, in both directions, so "retries nothing" cannot decay into "nobody looked."
  
  The other four retry a dependency they do not control. Media re-drives an unreachable model, an unreachable Stream API, and a video whose asset is still encoding — enrichment is started once on finalize and never again, so a fault wrongly called terminal is an asset that silently keeps no alt text. Support re-drives a model that did not answer, which is the case `ai/classify.ts` already refused to swallow. Vector re-drives an embedding call, because a page is re-selectable until its upsert is accepted. Email's policy was already written and tested in `send/retryPolicy.ts`; this is the import.
  
  Three capabilities needed a code before they could state one. Workers AI throws a raw `Error`, which `classifyWorkflowFault` reads as `unclassified` — terminal — so the one genuinely transient fault in a classification, an enrichment or a re-embed would have been the one that never got a retry. Each now wraps its binding call once, at its own seam, as `core/upstream_failed`: the same vocabulary secrets and payments already use, with the binding's own words in `detail`, which the HTTP codec strips. A model that answered *wrongly* keeps its existing terminal code — the split is by code, because a code is all the durable step can act on.
  
  `core/src/workflow/retryClassification.test.ts` now holds one list instead of two. `UNCLASSIFIED` is gone with the last of its entries, and the gate is planted against on the real tree: a raw `step.do` restored to a shipped entrypoint fails it in both directions.

- [`a35e37b`](https://github.com/pithy-sh/pithy/commit/a35e37b0b5f9116ecfa633b8f8df968ce67d964d) Thanks [@kingmesal](https://github.com/kingmesal)! - Every Worker this kit deploys now runs the compatibility date its adopters run.
  
  Nine of them were pinned at `2025-01-01` — the leaderboard rank pass, the secrets manager, and the email, media, payments, storage, support, testers and vector Workflow hosts. Fifteen months of workerd behind them, and not one of it chosen: a new capability's `wrangler.jsonc` is written by copying a sibling's, so the first Worker's unconsidered default reached the ninth. Seventeen `vitest.workers.config.ts` files had copied it too, which is the worse half — a harness pinned behind the Worker it is evidence about is not evidence, and [#385](https://github.com/pithy-sh/pithy/issues/385) spent a day on a phantom `unhandledrejection` only the harness could still produce.
  
  **The date is `2026-06-01`, and `2026-03-03` was declined.** `2026-03-03` is the minimum that fixes [#385](https://github.com/pithy-sh/pithy/issues/385)'s behavior, and the minimum that fixes the last bug is exactly what `2025-01-01` once was. `2026-06-01` is what `pithy init` already scaffolds and what `templates/starter` already states, so the kit's own Workers run what its users run and this tree holds one date rather than two.
  
  It is stated once, in `compatibility.ts` at the repository root, with the argument beside it. The workers configs import it. The `wrangler.jsonc` files cannot — JSONC has no imports — so each states the literal under a comment pointing there, and `cli/src/ci/compatibilityDates.test.ts` fails on any Worker manifest behind the floor, any workers config that writes a date instead of importing it, any Worker run ahead of the harness that exercises it, and any scaffolder stamping an adopter's first Worker behind the kit. All four were planted and watched go red.
  
  **Nothing changed under the move.** Every workers suite was run before and after: 17 packages, 2,212 tests, the same pass on both sides. The one deliberate difference is `@pithy-sh/auth`, which drops the explicit `unhandled_rejection_after_microtask_checkpoint` [#385](https://github.com/pithy-sh/pithy/issues/385) added — the date is three months past where workerd turns it on. That removal is the proof the date took effect rather than a tidy-up: with the flag gone and the date set back to `2026-03-02`, the two phantom rejections return.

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

- [`2337456`](https://github.com/pithy-sh/pithy/commit/2337456baed2faba0372d19d88489eb4ad80254b) Thanks [@kingmesal](https://github.com/kingmesal)! - A workers suite cannot see a Cloudflare credential, and the guard that says so cannot be emptied.
  
  [#198](https://github.com/pithy-sh/pithy/issues/198) stopped unit suites authenticating against a live account, and the fix exempted every `*.workers.test.ts` project on a sound reason: workerd inherits nothing from the host, so there is no ambient token to blank. That answers **inheritance** and says nothing about **declaration**. A `cloudflareTest({ miniflare: { bindings } })` entry writes a host-computed value into workerd's `process.env` by design — five configs use it for `SECRETS_ENCRYPTION_KEYS: devEncryptionKeys()`, a key minted for the test and exactly what bindings are for — and the shape one line over is `CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN`. Nothing refused it. The exemption was a door.
  
  **Two gates close it, and they are halves rather than duplicates.** `vitest.workers.setup.ts` at the repository root runs inside workerd and throws on any Cloudflare credential visible there, whatever put it in — a binding, a future pool option, a harness change nobody read. All seventeen workers projects load it. And `packages/cli/src/ci/testIsolation.test.ts` refuses a workers config that reads `process.env` at all. Neither is redundant: a declaration reading the operator's shell carries nothing on a machine with no token exported, which is every CI runner, so the runtime guard passes a real leak on exactly the machine the gate has to be trusted on. Measured — a planted `process.env.CLOUDFLARE_API_TOKEN ?? ""` ran 166 tests green with no token exported. The scan owns the declaration; the guard owns the runtime.
  
  **The runtime guard reads the bindings, not only `process.env`, because a compatibility flag decided whether those are the same thing.** A declared binding lands in `process.env` only while the config states `compatibilityFlags: ["nodejs_compat"]`. Measured on `@pithy-sh/core`: delete that one line, declare `bindings: { CLOUDFLARE_API_TOKEN: "leaked-nocompat" }`, and the whole set goes green — the scan returns `[]`, the workerd assertions pass, and the credential is fully readable from any test through `env` from `cloudflare:test`. Blindness cannot be detected from inside either: with the flag and without it, `typeof process` is `"object"`, the key set is the same seven, and `process.version` is `"v22.19.0"`. So the guard reads the bindings themselves, where no flag can hide them, and `testIsolation.test.ts` holds every workers config to the flag — a suite exercising a workerd the deployed Worker is not is worth refusing on its own.
  
  **The source scan follows the imports rather than the file name.** Its own docblock rejected a narrower rule as "walked around by a helper that reads the environment one call away", and a rule scoped to `vitest.workers.config.ts` had that hole: all seventeen import `../../vitest.shared`, where an `export const HOST_TOKEN = process.env.CLOUDFLARE_API_TOKEN ?? ""` would be invisible and would flow straight into a `bindings` entry. The population is now every repository module a config reaches, transitively — derived by walking relative imports, so the next one is covered by the commit that adds it — and a specifier the walk cannot resolve is reported rather than skipped. The stripper it reads through is string-aware for the same reason: a `//` inside a URL and a `/*` inside a `**/*` glob each forged a comment that blanked a real `process.env` read, and both were silent.
  
  **`visibleCredentialKeys` is the one new export**, on `@pithy-sh/cloudflare`'s `src/env/devVars`. It answers which of `CLOUDFLARE_ENV_KEYS` an environment carries a non-empty value for — non-empty, because `vitest.shared.ts` pins all four to `""` and the CLI's `process.env` overlay already reads a blank as unset. That module imports nothing at all, and now must keep importing nothing: it is bundled into workerd as well as run on the host, so a `node:` import in it breaks seventeen suites at collection.
  
  **The guard is gated on doing something, which for one review it was not.** Every check around it proved seventeen configs cite the file and that the file exists. Replace its body with `export {};` and all of them stay green — 18 passed in the CLI gate, 169 in `@pithy-sh/core`'s workers project — with the whole mechanism retired in silence. That is this repository's named recurring defect one level up from where the change looked for it. So the guard records its scan on `globalThis` and `packages/core/src/worker/envIsolation.workers.test.ts` reads the record back from inside workerd, where the guard runs. The throw is the one clause still held by text, and deliberately: proving it at runtime means putting a live credential into a real workers pool.
  
  **The scaffolded config is scanned too.** `templates/starter/vitest.workers.config.ts` can state neither setup file — both are absolute paths only this checkout has — so it stays out of the walk that loads configs. It does not stay out of the source scan, which names no path and forbids a text. It is the one workers config in this tree that becomes somebody else's code, so a scaffolded `bindings: { CLOUDFLARE_API_TOKEN: … }` would ship from here and reach *their* account.
  
  **Nothing changes for an adopter's own repository.** The scaffold is unchanged, and the guard is a repository-root file that `pithy init` does not copy. What moves in these tarballs is a `setupFiles` line in seventeen `vitest.workers.config.ts` files that pack with their `src`, plus the new function — no runtime code, and nothing an import of `@pithy-sh/<capability>` reaches.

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

- [#76](https://github.com/pithy-sh/pithy/pull/76) [`dd224b1`](https://github.com/pithy-sh/pithy/commit/dd224b1aeffcb0bc9b0c105015acc5b460817d94) Thanks [@kingmesal](https://github.com/kingmesal)! - Fix two migration-order collisions that broke `pithy migrate`.
  
  Migration orders must be unique per database. `auth` and `media` both claimed 300, and `rating` and `ledger` both claimed 600 — so `pithy migrate` threw `duplicate migration order` for any project composing either pair. Storing media against an identity is the ordinary case, so the first pair broke most projects that used both.
  
  Media moves to 350, after the auth tables its records reference. Ledger moves to 650. Nothing has been released, so no applied migration key changes.
  
  The reason these survived is that every test composed synthetic capabilities and none composed the real set — the check in `createMigrationRegistry` only fires when a project actually pairs the two. A meta-test now reads every declared order out of the tree and fails on a duplicate within a database, and fails again if a new capability declares an order without registering it.
- Updated dependencies [[`5367798`](https://github.com/pithy-sh/pithy/commit/5367798875f200a46ec7e7a51c223e39a8b83380), [`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64), [`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64), [`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64), [`bd6b339`](https://github.com/pithy-sh/pithy/commit/bd6b339d155ee5ec0746f42f5fb0e39d21a8f33d), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`bd9899e`](https://github.com/pithy-sh/pithy/commit/bd9899edc6af695a1ac795e83ff4cb073fd2d929), [`bd9899e`](https://github.com/pithy-sh/pithy/commit/bd9899edc6af695a1ac795e83ff4cb073fd2d929), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`84beb3b`](https://github.com/pithy-sh/pithy/commit/84beb3b050b9f3643cfee9a11578a780cabd08df), [`35aabdd`](https://github.com/pithy-sh/pithy/commit/35aabdd1f1153ac0ccedff35f224cf9ac596daa2), [`5e93279`](https://github.com/pithy-sh/pithy/commit/5e9327927c0f59e1d94387f2880ddba0043ec600), [`30c6404`](https://github.com/pithy-sh/pithy/commit/30c6404bfe7b17821daf4ec9458b56939866aa14), [`e38b5ff`](https://github.com/pithy-sh/pithy/commit/e38b5ffefcf9a48e61a34da8811188bee3ea74c9), [`d597eb3`](https://github.com/pithy-sh/pithy/commit/d597eb3c6f07c8bb47f5c00c19f7402f8327a46d), [`e04870f`](https://github.com/pithy-sh/pithy/commit/e04870fab31169f0721e9625ef8609f66a0a9f5d), [`27be7e1`](https://github.com/pithy-sh/pithy/commit/27be7e18ec4b014ab9a45785ae34802920c7ccc0), [`a75a932`](https://github.com/pithy-sh/pithy/commit/a75a932b642026ed146f24bf63914ce6f0d8943f), [`da4525b`](https://github.com/pithy-sh/pithy/commit/da4525b6097fb2f8eca3a06b4a0e02ad66634b3d), [`550252e`](https://github.com/pithy-sh/pithy/commit/550252e8304bc1f9a6bf94d440c50f8a6b974616), [`3a75222`](https://github.com/pithy-sh/pithy/commit/3a752227e5030eb8f01668e1540a057b26cad163), [`7eef492`](https://github.com/pithy-sh/pithy/commit/7eef492699697a1c964da9d54059caef54c51ff9), [`704f8fa`](https://github.com/pithy-sh/pithy/commit/704f8faf6e94aafe115df7d74ac34b1f868b211f), [`08c317c`](https://github.com/pithy-sh/pithy/commit/08c317cd8b897be5e744c7d3483f4126f67b3b8a), [`57c6df1`](https://github.com/pithy-sh/pithy/commit/57c6df11e5e553de8b034aba66db929dbd165c3e), [`0f912a2`](https://github.com/pithy-sh/pithy/commit/0f912a2677ea731d16659cf6d3f5e98b11d3c53f), [`953ff0e`](https://github.com/pithy-sh/pithy/commit/953ff0e3939024c1c00beb95fcb900a9ac22497a), [`16115c4`](https://github.com/pithy-sh/pithy/commit/16115c463287cd9222aaa05f9658020e43ec41b7), [`973d79f`](https://github.com/pithy-sh/pithy/commit/973d79ffbd0f79ff63a2055fd41d44c4529f0a6d), [`67a367b`](https://github.com/pithy-sh/pithy/commit/67a367bb1a52e9120b86f4947e9e4c43451d54e8), [`b0275f0`](https://github.com/pithy-sh/pithy/commit/b0275f0fef37a3c6434df108958c1e2a2bc9ee1e), [`2d014a2`](https://github.com/pithy-sh/pithy/commit/2d014a29940281261a79deaba2d24a61339e3d80), [`3609c2a`](https://github.com/pithy-sh/pithy/commit/3609c2a56e7388e1931dcb52be74390df38d6472), [`1cf67d1`](https://github.com/pithy-sh/pithy/commit/1cf67d1a8f6e94be70643d6e3c4779eb0913612c), [`6ba91d8`](https://github.com/pithy-sh/pithy/commit/6ba91d8f967bd42460a81338a3629ce08b51b8a9), [`3ad79d5`](https://github.com/pithy-sh/pithy/commit/3ad79d588d0dbac87003bdbf452443775529d7a3), [`df8362f`](https://github.com/pithy-sh/pithy/commit/df8362f77007dbd9b3248785eaab0231967426ea), [`d0e1744`](https://github.com/pithy-sh/pithy/commit/d0e1744f75cd0520252d36efb7309875fe678327), [`fa29441`](https://github.com/pithy-sh/pithy/commit/fa294411c8169e47f639c92e915fb248110bac08), [`19312ab`](https://github.com/pithy-sh/pithy/commit/19312aba66567a06fa46ef3394711eadd3f8bd1e), [`ffb4dfe`](https://github.com/pithy-sh/pithy/commit/ffb4dfe135a3b3bb306d9ba7a14aaa7103db14e2), [`de57027`](https://github.com/pithy-sh/pithy/commit/de57027baf1d17e3554ba7da0821224fc2457bb1), [`84e3325`](https://github.com/pithy-sh/pithy/commit/84e332579c3ce5ac2c8e0d4f5e7134a4d8105413), [`1943dc4`](https://github.com/pithy-sh/pithy/commit/1943dc442ce72a081158b65d4053707b668e7d67), [`cf37943`](https://github.com/pithy-sh/pithy/commit/cf37943eb1a7853462f23a55c2dc12fe9a7d5c8f), [`513483b`](https://github.com/pithy-sh/pithy/commit/513483b8476fd6c32ea5e880211b869a2bb8a7cb), [`3bca514`](https://github.com/pithy-sh/pithy/commit/3bca514e9bfbe1bab8ddc62a8da622af252780ea), [`5f1dd10`](https://github.com/pithy-sh/pithy/commit/5f1dd10965494118a94ef5f0f11c1fd8726b9674), [`fc7f19f`](https://github.com/pithy-sh/pithy/commit/fc7f19f6a4248eef00c98d6e907a14846a99a169), [`6e3c977`](https://github.com/pithy-sh/pithy/commit/6e3c977fe0aa7d0644aeac8a07c4032b5432d764), [`fe6081a`](https://github.com/pithy-sh/pithy/commit/fe6081a7d517789e81b7772ed2dea7a56a2fb745), [`bc3c8ec`](https://github.com/pithy-sh/pithy/commit/bc3c8ec8efb26028878aaf5bac1d276ff159149e), [`cd5c150`](https://github.com/pithy-sh/pithy/commit/cd5c1504739fbf39513cd5b0dc469093007df903), [`5ff5dd1`](https://github.com/pithy-sh/pithy/commit/5ff5dd1ad98c9ab469436c7fa2425e38c0662a18), [`b1bf0fb`](https://github.com/pithy-sh/pithy/commit/b1bf0fbee38e1f2e3854b529502e8046f7327f49), [`a2a6e83`](https://github.com/pithy-sh/pithy/commit/a2a6e832b2fde486dc1dfd3fe1e47189d7b872c4), [`52a7896`](https://github.com/pithy-sh/pithy/commit/52a7896a425163dd00c751fa9928d4b48e7b177f), [`0d14086`](https://github.com/pithy-sh/pithy/commit/0d140860f5907f04fc362f9f9e4debe2b21328e9), [`97cd84a`](https://github.com/pithy-sh/pithy/commit/97cd84ad01b94e6392de31f48eee7fcd7d23d653), [`a35e37b`](https://github.com/pithy-sh/pithy/commit/a35e37b0b5f9116ecfa633b8f8df968ce67d964d), [`a81d012`](https://github.com/pithy-sh/pithy/commit/a81d0123dd13dfb41736927bc47801a6e475a095), [`bc1ddf1`](https://github.com/pithy-sh/pithy/commit/bc1ddf137d253790dc74633b09cb505fb1865bd6), [`47e40ff`](https://github.com/pithy-sh/pithy/commit/47e40ff274e03100da64b87f5af190bf3025f2e4), [`52b27f7`](https://github.com/pithy-sh/pithy/commit/52b27f7f67b5741ead702323d57754f2c07a4aad), [`36a66e7`](https://github.com/pithy-sh/pithy/commit/36a66e70630552c86722c71e62783a42cc094f27), [`36a66e7`](https://github.com/pithy-sh/pithy/commit/36a66e70630552c86722c71e62783a42cc094f27), [`2ea39d9`](https://github.com/pithy-sh/pithy/commit/2ea39d946f458d78a25fa54f47584cd98a982dfc), [`2ea39d9`](https://github.com/pithy-sh/pithy/commit/2ea39d946f458d78a25fa54f47584cd98a982dfc), [`0986bda`](https://github.com/pithy-sh/pithy/commit/0986bdaac380f740c1fbc2953078f5e23137f356), [`0133b53`](https://github.com/pithy-sh/pithy/commit/0133b53ccec0eb03664bb3ff289a19f4c716d33c), [`8c90e2c`](https://github.com/pithy-sh/pithy/commit/8c90e2c5b22b5a16e8372450af0d8068cfdacd29), [`4ef5951`](https://github.com/pithy-sh/pithy/commit/4ef595178dddfc38e128f16c560cb9aa7769f1ae), [`05fb8b4`](https://github.com/pithy-sh/pithy/commit/05fb8b4c83d0cd2aa923709cc0dac00010b1971d), [`55af6d2`](https://github.com/pithy-sh/pithy/commit/55af6d2e421b8f476901e914124648e0c0ba0334), [`802513a`](https://github.com/pithy-sh/pithy/commit/802513a473828eee404b08d328a912b6b1faa8a4), [`31a7620`](https://github.com/pithy-sh/pithy/commit/31a7620a6bc5a05d43a4ec00cb4395af28fff0a5), [`2337456`](https://github.com/pithy-sh/pithy/commit/2337456baed2faba0372d19d88489eb4ad80254b), [`31dd6e9`](https://github.com/pithy-sh/pithy/commit/31dd6e935b157a5dac4d23eec9ca2f5b60b4f3b3), [`1071ace`](https://github.com/pithy-sh/pithy/commit/1071aceaad8a9d9e4acc9ac8b14c239cdc6ffe31), [`c9f2016`](https://github.com/pithy-sh/pithy/commit/c9f2016f3472213f9360bce740cac969f1efb632), [`a9d0368`](https://github.com/pithy-sh/pithy/commit/a9d0368637888d18a136251e41e97de3dd08347b), [`067355c`](https://github.com/pithy-sh/pithy/commit/067355c9eb378744ea2f98a368a5f46a07e74fca), [`818a596`](https://github.com/pithy-sh/pithy/commit/818a59624d1b2fa4370cd713abb66f3bdbbc746f), [`829ead9`](https://github.com/pithy-sh/pithy/commit/829ead903f8b41574f3581d659761e88a2d56d9a), [`b9219d8`](https://github.com/pithy-sh/pithy/commit/b9219d83ab90b7bc69ede9b590f2cc7ee5855d35), [`2bfb410`](https://github.com/pithy-sh/pithy/commit/2bfb41068b43979e5ff127b20bb5193b7a724410), [`8659595`](https://github.com/pithy-sh/pithy/commit/86595955a0f190d7c8efa534c0bfed23e532b21c), [`aaaeeff`](https://github.com/pithy-sh/pithy/commit/aaaeeffce8e921e2dbf71e946768cffd1da6cace), [`bb65b40`](https://github.com/pithy-sh/pithy/commit/bb65b409a2c1fcdf262de7d39c00314ff135979c), [`dd224b1`](https://github.com/pithy-sh/pithy/commit/dd224b1aeffcb0bc9b0c105015acc5b460817d94), [`dd224b1`](https://github.com/pithy-sh/pithy/commit/dd224b1aeffcb0bc9b0c105015acc5b460817d94), [`3c8ffb3`](https://github.com/pithy-sh/pithy/commit/3c8ffb30480595354e83447c8dda2e2e9611f4a1), [`0ee382b`](https://github.com/pithy-sh/pithy/commit/0ee382b9c6eafbbe42f79fd9ac225ed11bbfb03f), [`fcb9502`](https://github.com/pithy-sh/pithy/commit/fcb950247371ca44c978b600d5bc1bdbd72b93b9), [`1f6afb8`](https://github.com/pithy-sh/pithy/commit/1f6afb89661b03639018c6854616d8a26931d24b), [`c645d19`](https://github.com/pithy-sh/pithy/commit/c645d190022da1bde420d1f03c30bbd98f007234), [`c58405e`](https://github.com/pithy-sh/pithy/commit/c58405ef35bf57cbd0ddf70c5f8651bba90d6b4f), [`0ce4cea`](https://github.com/pithy-sh/pithy/commit/0ce4cea8e8995dc5fe38601fda130a65e84b95b0), [`67d2cc4`](https://github.com/pithy-sh/pithy/commit/67d2cc4633f0fd66e328092e2aabce1dead48713), [`5668f08`](https://github.com/pithy-sh/pithy/commit/5668f0874a8df0fa9ad8477f3e1b48b46c181054), [`a4ab423`](https://github.com/pithy-sh/pithy/commit/a4ab423f07fd8d77061930c602444d5e9562d208), [`6f31178`](https://github.com/pithy-sh/pithy/commit/6f311786f8e2784d4fae7d95c9070e16e37e48c5), [`288848e`](https://github.com/pithy-sh/pithy/commit/288848e849f2aadf1f9444b3db03d94b781a0e1b), [`d74ce14`](https://github.com/pithy-sh/pithy/commit/d74ce140f5c19848eb7415d6b6ee86815107f83c), [`14ea4eb`](https://github.com/pithy-sh/pithy/commit/14ea4ebc48d29c0ee4bce102998afdadba39458f), [`af1871b`](https://github.com/pithy-sh/pithy/commit/af1871b7e467d4e69e287038deaa0023e9c94ac3), [`e92a9a0`](https://github.com/pithy-sh/pithy/commit/e92a9a0d3658745909e36d7d4c42a53716351653), [`535755a`](https://github.com/pithy-sh/pithy/commit/535755a799a16e290b745eb18cf50aba6113bbbe), [`a9fe34f`](https://github.com/pithy-sh/pithy/commit/a9fe34f7d3a1ec4bb881de3604b0f37d7ebcf982), [`f238b0a`](https://github.com/pithy-sh/pithy/commit/f238b0a63d16608bf203ffc763f800f29d535a80), [`b22db91`](https://github.com/pithy-sh/pithy/commit/b22db91d2dcd39b4c95bd53f082c98e5df952fff), [`0ad7c74`](https://github.com/pithy-sh/pithy/commit/0ad7c744a8898824e1dc9de075afec7dd81f079a), [`4b57172`](https://github.com/pithy-sh/pithy/commit/4b57172c27bf872d751f1bbe48eff412aedb9c02), [`2811006`](https://github.com/pithy-sh/pithy/commit/2811006b836a63d56002e0858ec6db697698807e), [`d42946d`](https://github.com/pithy-sh/pithy/commit/d42946d4ad2c6b78240fb99f29fb85dc5ff30ae2), [`309a384`](https://github.com/pithy-sh/pithy/commit/309a38476c57f4d33e01f67cc08f06436bf292e2), [`5dc508a`](https://github.com/pithy-sh/pithy/commit/5dc508a20d19c6e03beca35b799df8df9e772252), [`241ce03`](https://github.com/pithy-sh/pithy/commit/241ce0371d16cd9883ac7fdb7badc04247ca3a04), [`fdba68c`](https://github.com/pithy-sh/pithy/commit/fdba68c1daffe094d566b0f37ba305ca2f715f85), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`e5b8a60`](https://github.com/pithy-sh/pithy/commit/e5b8a6072612d8e0a331833c0bc6e2b7c86b9ce4), [`16163db`](https://github.com/pithy-sh/pithy/commit/16163dbc7ef1e4a2f01410edc94253f406fcd503), [`14ea4eb`](https://github.com/pithy-sh/pithy/commit/14ea4ebc48d29c0ee4bce102998afdadba39458f), [`5d69fb5`](https://github.com/pithy-sh/pithy/commit/5d69fb57c06d6a8d28a2bce43ccc3cf6e0c04097), [`d60788a`](https://github.com/pithy-sh/pithy/commit/d60788ac98e4317368156bdac438cebd621788a2), [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6), [`16163db`](https://github.com/pithy-sh/pithy/commit/16163dbc7ef1e4a2f01410edc94253f406fcd503), [`1e8c8c7`](https://github.com/pithy-sh/pithy/commit/1e8c8c7f80ca5f3b96ad48c859c90ac264c6c3f3), [`0ff0cd5`](https://github.com/pithy-sh/pithy/commit/0ff0cd54cb926a015b3bac7383976a36729788d4), [`532e438`](https://github.com/pithy-sh/pithy/commit/532e4381fe863d723734cb16841411d5d7541c52), [`128f0d3`](https://github.com/pithy-sh/pithy/commit/128f0d32907cbcc3856c38dc4b2d590e1423b156), [`96e5f51`](https://github.com/pithy-sh/pithy/commit/96e5f5120fd496665bb1019d8465183ae9e02e5a), [`24ae9cd`](https://github.com/pithy-sh/pithy/commit/24ae9cd339894399b424506902bcf7076ff6530b), [`9b5f242`](https://github.com/pithy-sh/pithy/commit/9b5f242a1e522feb1f7c04d7357bcdbc590bce9d), [`b84ec9e`](https://github.com/pithy-sh/pithy/commit/b84ec9ec2b785d4756067f6fdc8c4780bf978e1e), [`0bb29e2`](https://github.com/pithy-sh/pithy/commit/0bb29e26617e3003ea1229415b623e0bb658f205), [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6), [`20c4f6c`](https://github.com/pithy-sh/pithy/commit/20c4f6c55b628318a700840ca9584b433eeaca3d), [`3c011eb`](https://github.com/pithy-sh/pithy/commit/3c011eba0febe0f9c2a179388e48905beae17e1e), [`3a65e71`](https://github.com/pithy-sh/pithy/commit/3a65e71641d23d34a73d0b73128c7c02f0e65410), [`6f31178`](https://github.com/pithy-sh/pithy/commit/6f311786f8e2784d4fae7d95c9070e16e37e48c5), [`324d771`](https://github.com/pithy-sh/pithy/commit/324d771a67866cf6ecc9aee82c36fd5d31512a60), [`3a65e71`](https://github.com/pithy-sh/pithy/commit/3a65e71641d23d34a73d0b73128c7c02f0e65410)]:
  - @pithy-sh/cloudflare@0.1.0
  - @pithy-sh/core@0.1.0
  - @pithy-sh/secrets@0.1.0
  - @pithy-sh/storage@0.1.0
