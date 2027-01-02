# @pithy-sh/secrets

## 0.7.2

### Patch Changes

- Updated dependencies [[`86230c2`](https://github.com/pithy-sh/pithy/commit/86230c27294dc312849fd45935327ffb97e186db), [`f9f6d68`](https://github.com/pithy-sh/pithy/commit/f9f6d6834948e161af952ff34fbda2dfa4ad2caf)]:
  - @pithy-sh/core@0.30.0
  - @pithy-sh/cloudflare@0.13.1

## 0.7.1

### Patch Changes

- Updated dependencies [[`35a2f5d`](https://github.com/pithy-sh/pithy/commit/35a2f5dabe6a1280ac6a17577155bafe6983fc87), [`58b2a2e`](https://github.com/pithy-sh/pithy/commit/58b2a2e8d4fa0cf0211fcd5fff9f67e67e637463), [`6129ec7`](https://github.com/pithy-sh/pithy/commit/6129ec7ab4bb4d3c85eda1e0b8c7fdc7f1205664), [`57c5d31`](https://github.com/pithy-sh/pithy/commit/57c5d3164f9b64ae67968ee67ceed2f1cdfbcd5b), [`2ab1d46`](https://github.com/pithy-sh/pithy/commit/2ab1d46c415c5ef10c2b0406424de5dc56b38fe1)]:
  - @pithy-sh/core@0.29.0
  - @pithy-sh/cloudflare@0.13.0

## 0.7.0

### Minor Changes

- [#1074](https://github.com/pithy-sh/pithy/pull/1074) [`615f790`](https://github.com/pithy-sh/pithy/commit/615f7904d08e30e0b4c11d195ac81191d14254b9) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker loads each capability's routes, schemas and messages on the first request that needs them, not at startup, so it starts in a fraction of the CPU and stays well inside Cloudflare's startup limit. A capability built outside the kit hands core a loader for its routes; see the capability guide.

### Patch Changes

- Updated dependencies [[`615f790`](https://github.com/pithy-sh/pithy/commit/615f7904d08e30e0b4c11d195ac81191d14254b9), [`0520147`](https://github.com/pithy-sh/pithy/commit/05201479b4e0201f8b68d6333e41e0a96d526d5b)]:
  - @pithy-sh/core@0.28.0
  - @pithy-sh/cloudflare@0.12.0

## 0.6.15

### Patch Changes

- Updated dependencies [[`eb4e770`](https://github.com/pithy-sh/pithy/commit/eb4e770abd44b560388981e025e773b840597e7b), [`74567f8`](https://github.com/pithy-sh/pithy/commit/74567f80ddd562412af53ec1910deb9200f06235), [`29cccdf`](https://github.com/pithy-sh/pithy/commit/29cccdfa2f85a55d6216616c548069e1fb5bf708), [`d6293f6`](https://github.com/pithy-sh/pithy/commit/d6293f63802dc0414abcde48bff62bc36f41bc7c)]:
  - @pithy-sh/core@0.27.0
  - @pithy-sh/cloudflare@0.11.1

## 0.6.14

### Patch Changes

- Updated dependencies [[`334ffe3`](https://github.com/pithy-sh/pithy/commit/334ffe39d4f28c12d6c80b40327df60f46011e50)]:
  - @pithy-sh/core@0.26.0
  - @pithy-sh/cloudflare@0.11.0

## 0.6.13

### Patch Changes

- Updated dependencies [[`928aeb1`](https://github.com/pithy-sh/pithy/commit/928aeb17d5eafba2751b902bdc6abad416cfe56e), [`0d3be61`](https://github.com/pithy-sh/pithy/commit/0d3be612809df0f37e3f40428a9aa89e2326fa73)]:
  - @pithy-sh/core@0.25.0
  - @pithy-sh/cloudflare@0.10.8

## 0.6.12

### Patch Changes

- Updated dependencies [[`5e09159`](https://github.com/pithy-sh/pithy/commit/5e09159dd34e845573a4f555afdb4f5f01443c86)]:
  - @pithy-sh/core@0.24.0
  - @pithy-sh/cloudflare@0.10.7

## 0.6.11

### Patch Changes

- Updated dependencies [[`6889209`](https://github.com/pithy-sh/pithy/commit/6889209c48ef9df9e1511432fe1b070d98f57af7), [`197657e`](https://github.com/pithy-sh/pithy/commit/197657e0bf1f60f656291c6f03e70991bcc90838)]:
  - @pithy-sh/core@0.23.0
  - @pithy-sh/cloudflare@0.10.6

## 0.6.10

### Patch Changes

- Updated dependencies [[`f981136`](https://github.com/pithy-sh/pithy/commit/f98113667b52e62adb3c87fb9afc0da20dc00719), [`684b598`](https://github.com/pithy-sh/pithy/commit/684b5988cf7f067907ca917b0aa3a160201b19cd), [`358f6c4`](https://github.com/pithy-sh/pithy/commit/358f6c425d916a3976a6dd909f930d2bbd17ec88)]:
  - @pithy-sh/core@0.22.0
  - @pithy-sh/cloudflare@0.10.5

## 0.6.9

### Patch Changes

- [#990](https://github.com/pithy-sh/pithy/pull/990) [`dfb0986`](https://github.com/pithy-sh/pithy/commit/dfb09868bc6650779ed618f6a0837e92134de907) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add` writes the test bindings a capability needs, so the first Workers test after `pithy add secrets` passes.
- Updated dependencies [[`dfb0986`](https://github.com/pithy-sh/pithy/commit/dfb09868bc6650779ed618f6a0837e92134de907), [`5504976`](https://github.com/pithy-sh/pithy/commit/5504976482aeaea000fa212524f0353a27310da1), [`95d7e43`](https://github.com/pithy-sh/pithy/commit/95d7e43fc18408e915e57d3f7512b0d7af56abe4)]:
  - @pithy-sh/core@0.21.0
  - @pithy-sh/cloudflare@0.10.4

## 0.6.8

### Patch Changes

- [#971](https://github.com/pithy-sh/pithy/pull/971) [`9890353`](https://github.com/pithy-sh/pithy/commit/98903531e255a9a5050d8a74983f9c6fd07c2791) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker that owns its database gets its own capability hosts, so its email sends and its audit chain is checkpointed.
  
  Security: A Worker that owned its database never had its audit chain checkpointed, so a change to its audit rows went undetected.
- Updated dependencies [[`9890353`](https://github.com/pithy-sh/pithy/commit/98903531e255a9a5050d8a74983f9c6fd07c2791), [`8193d4f`](https://github.com/pithy-sh/pithy/commit/8193d4f7a5ef0d5294f7b639f0d289dcd35dc050)]:
  - @pithy-sh/core@0.20.0
  - @pithy-sh/cloudflare@0.10.3

## 0.6.7

### Patch Changes

- Updated dependencies [[`bc72a45`](https://github.com/pithy-sh/pithy/commit/bc72a45f5ea7119daa21b8d27aa15fbc454d23a3), [`f48bc27`](https://github.com/pithy-sh/pithy/commit/f48bc27b3c00462a0dbd0b071fbe088e5ff38381)]:
  - @pithy-sh/core@0.19.0
  - @pithy-sh/cloudflare@0.10.2

## 0.6.6

### Patch Changes

- Updated dependencies [[`ba1da3c`](https://github.com/pithy-sh/pithy/commit/ba1da3c323707f52d04831399685167df4be61ab), [`c286341`](https://github.com/pithy-sh/pithy/commit/c28634177e572427971b44afde974c5ebdb27ac1), [`7225148`](https://github.com/pithy-sh/pithy/commit/72251485c7be6669f3eabd96882d9ad75ebc17e3)]:
  - @pithy-sh/core@0.18.0
  - @pithy-sh/cloudflare@0.10.1

## 0.6.5

### Patch Changes

- Updated dependencies [[`d76c6c7`](https://github.com/pithy-sh/pithy/commit/d76c6c707813f114ffd6b51b7283401cfcfd3d85), [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7), [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7), [`46fa66b`](https://github.com/pithy-sh/pithy/commit/46fa66bebccd5992912f37a55e24b61e6b88923a)]:
  - @pithy-sh/core@0.17.0
  - @pithy-sh/cloudflare@0.10.0

## 0.6.4

### Patch Changes

- Updated dependencies [[`6a5d5ef`](https://github.com/pithy-sh/pithy/commit/6a5d5ef729b693894e8cc09e298439364bb15cd9)]:
  - @pithy-sh/core@0.16.0
  - @pithy-sh/cloudflare@0.9.0

## 0.6.3

### Patch Changes

- Updated dependencies [[`95122de`](https://github.com/pithy-sh/pithy/commit/95122dee96200ae3c01dffa2d6959be63efe01a1)]:
  - @pithy-sh/core@0.15.0
  - @pithy-sh/cloudflare@0.8.1

## 0.6.2

### Patch Changes

- [#855](https://github.com/pithy-sh/pithy/pull/855) [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy` now ships an MCP server, so an agent can administer your Pithy application through the same scoped, audited control-plane seam the dashboard uses, with its tools discovered from what your Worker composes, on your machine with its own key or in CI with no key at all.

- [#855](https://github.com/pithy-sh/pithy/pull/855) [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45) Thanks [@kingmesal](https://github.com/kingmesal)! - Every control-plane scope now says what kind of operation it is, so a management client can cap what an agent is granted, and a management client or `pithy dashboard connections --principal` can find and revoke everything one person authorized.
- Updated dependencies [[`a0330f0`](https://github.com/pithy-sh/pithy/commit/a0330f072bba28704301326f0b605e76a2fe6278), [`4308d78`](https://github.com/pithy-sh/pithy/commit/4308d78535533b02f25847f5fb46d1b84968605a), [`aa818f4`](https://github.com/pithy-sh/pithy/commit/aa818f4aac8ef6df09a074ff14b7dfc839606694), [`0eb6eab`](https://github.com/pithy-sh/pithy/commit/0eb6eab0df433d420cd95e0d27f0be4a6ec7c582), [`24b1744`](https://github.com/pithy-sh/pithy/commit/24b17441d5dc9e75e123bf2da631aa8e657f1e0e), [`b0bccd8`](https://github.com/pithy-sh/pithy/commit/b0bccd8fbfae8cc5750013341bc102f99afc57fa), [`7a1664c`](https://github.com/pithy-sh/pithy/commit/7a1664c445e6f84fc5ab55c1b30c8ec2e73fe426), [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45), [`204b5d5`](https://github.com/pithy-sh/pithy/commit/204b5d5a8f7a901a65a83eaecc6303196709fcdc), [`f04d818`](https://github.com/pithy-sh/pithy/commit/f04d818b2e498ddfc1b44eac707c51e7044634fb), [`df62262`](https://github.com/pithy-sh/pithy/commit/df622624dac2ad6b004b9e0d429ff1e701db3902), [`feb73e7`](https://github.com/pithy-sh/pithy/commit/feb73e7a55abe40485a689b5904430821e56f0c3), [`26bf2fe`](https://github.com/pithy-sh/pithy/commit/26bf2fed4e26b6c76d60f6c506c41e64ecbf6e0b), [`3a456ed`](https://github.com/pithy-sh/pithy/commit/3a456ed706627141ccfe270da09bcea0299e724d), [`2ca1808`](https://github.com/pithy-sh/pithy/commit/2ca18087e6ceba9cd4cc922df79559f4643f139e), [`97f7306`](https://github.com/pithy-sh/pithy/commit/97f73068fe9db8f2507590ac7c4fe7ef6b9dd16d), [`a51af92`](https://github.com/pithy-sh/pithy/commit/a51af92658b7dd8e3d2c6ef503d1647118240c78), [`13f8764`](https://github.com/pithy-sh/pithy/commit/13f876492403babf162d46207503832d4f61fb59), [`8c0081b`](https://github.com/pithy-sh/pithy/commit/8c0081be974673196052fadc7de1b455bb1bb523), [`6521c97`](https://github.com/pithy-sh/pithy/commit/6521c97975d328dd2fd023e0a378e934348ea4ce), [`3bf6b34`](https://github.com/pithy-sh/pithy/commit/3bf6b3483ee1f6cbf1b8e9cd96f57a557b336ca1), [`10eb7b1`](https://github.com/pithy-sh/pithy/commit/10eb7b1d5e1c61efbce076a31abd3f77021d59a7), [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45), [`1fcd6fb`](https://github.com/pithy-sh/pithy/commit/1fcd6fbae42500854f325c230ae5ea5c71813728), [`acc2f74`](https://github.com/pithy-sh/pithy/commit/acc2f74bdb160ff16ed0edf0bfa1143893bd5f1a)]:
  - @pithy-sh/core@0.14.0
  - @pithy-sh/cloudflare@0.8.0

## 0.6.1

### Patch Changes

- Updated dependencies [[`b9d0453`](https://github.com/pithy-sh/pithy/commit/b9d0453e25c61d80eece0d8a08ac9d25c8bbadea), [`4ea8960`](https://github.com/pithy-sh/pithy/commit/4ea8960e54418748aea3ac5864ec61c7573ce4a3), [`afe98cc`](https://github.com/pithy-sh/pithy/commit/afe98cc0686356fe7b5267cbc39ca452df0242b6), [`b576f58`](https://github.com/pithy-sh/pithy/commit/b576f58fcda3962faeae75ec04ec37f8c1947f41)]:
  - @pithy-sh/core@0.13.0
  - @pithy-sh/cloudflare@0.7.1

## 0.6.0

### Minor Changes

- [#804](https://github.com/pithy-sh/pithy/pull/804) [`2ec361e`](https://github.com/pithy-sh/pithy/commit/2ec361e9ab36d3f9a2907e0d5ca14d78914e3d3b) Thanks [@kingmesal](https://github.com/kingmesal)! - Mark a field `encrypted()` and it rests in D1 as an AES-256-GCM envelope bound to its row, findable by an optional blind index, and re-sealed onto each new key version by the nightly rotator, which retires the old one once nothing needs it.

- [#803](https://github.com/pithy-sh/pithy/pull/803) [`fc57559`](https://github.com/pithy-sh/pithy/commit/fc5755924da66f7b01c818084d21ff91ae10602c) Thanks [@kingmesal](https://github.com/kingmesal)! - Mark a field `pii`, `phi`, `secret`, or `pci` and it can no longer reach a log, an audit record, or an error detail — the call stops compiling, and `redact` gives you the masked view instead. Declare your classes with `pithy privacy enable` and `console` closes, deploys refuse to ship past it, and your control plane reports exactly which schemas and fields hold what — derived from the running code, so unmarking a field is a change leadership can see. `pithy privacy scan` suggests what to mark. It never decides for you.

### Patch Changes

- Updated dependencies [[`69b84a8`](https://github.com/pithy-sh/pithy/commit/69b84a8d9b9016969ff317825e398a739fb525c3), [`2ec361e`](https://github.com/pithy-sh/pithy/commit/2ec361e9ab36d3f9a2907e0d5ca14d78914e3d3b), [`fc57559`](https://github.com/pithy-sh/pithy/commit/fc5755924da66f7b01c818084d21ff91ae10602c)]:
  - @pithy-sh/core@0.12.0
  - @pithy-sh/cloudflare@0.7.0

## 0.5.0

### Minor Changes

- [#774](https://github.com/pithy-sh/pithy/pull/774) [`6978c6d`](https://github.com/pithy-sh/pithy/commit/6978c6d10dc231a6f0b9fe114902433bc209f031) Thanks [@kingmesal](https://github.com/kingmesal)! - Media now reports what was actually served — images delivered and minutes of video watched, per asset — read from Cloudflare's own analytics and joined to the assets you already have. A deployed application now holds one Cloudflare API token, `runtime`, minted with exactly what its capabilities call. **Breaking:** the secrets manager's own token and media's hand-made Images and Stream token are replaced by it; mint `runtime`, deploy, then revoke the old ones.
  
  Security: No exposure is fixed, and one is widened. A deployed application holds one minted token in place of two or three, one of which an operator built by hand with whatever permissions they picked, and its R2 bundles no longer carry the bootstrap token. That is fewer credentials, not less privilege per Worker: `runtime` is the union of every composed capability's `runtimePermissions`, and every Worker it is bound into holds all of it. With secrets composed, the internet-facing app Worker and the media host now hold Secrets Store Write over the account's flat store, production's master key included; before, only the manager did. The owner accepted that design. `docs/TOKENS.md` states it. A feature's Workers bind no runtime token, so branch code never holds it.

- [#783](https://github.com/pithy-sh/pithy/pull/783) [`61a99b9`](https://github.com/pithy-sh/pithy/commit/61a99b9457abaf150a4b0603b1ce597d1a72f489) Thanks [@kingmesal](https://github.com/kingmesal)! - A secret that declares how often it rotates now rotates on that schedule, and retires its old version only once nothing still needs it.

- [#780](https://github.com/pithy-sh/pithy/pull/780) [`e75c46c`](https://github.com/pithy-sh/pithy/commit/e75c46c5cea94b8f9175a68b5027324ba89a8155) Thanks [@kingmesal](https://github.com/kingmesal)! - Declare your own secrets table. Typed owner columns, the same encryption, the same rotation — and offboarding a tenant is one call.

### Patch Changes

- [#792](https://github.com/pithy-sh/pithy/pull/792) [`e7f84b3`](https://github.com/pithy-sh/pithy/commit/e7f84b35d35c2cab5fbd9429e23bbf9ca6fd3bf7) Thanks [@kingmesal](https://github.com/kingmesal)! - Deprovisioning email, secrets, support, storage, media or testers now deletes the Workflows it provisioned instead of leaving them in the account.
- Updated dependencies [[`27d8d53`](https://github.com/pithy-sh/pithy/commit/27d8d5376b755f91496df325815f3239716e4de7), [`68bc375`](https://github.com/pithy-sh/pithy/commit/68bc3754d340acfd495fb8bd28466c27fd5ed1ba), [`5a8fc16`](https://github.com/pithy-sh/pithy/commit/5a8fc166fdfdc0c8a7b157a9b7f76fab2fcee7e6), [`dcb2d74`](https://github.com/pithy-sh/pithy/commit/dcb2d74b58a0ec7a6ca706b2608839d10d686862), [`f0a13c6`](https://github.com/pithy-sh/pithy/commit/f0a13c65956bf8f58e91c7751362bbcd5c57db04), [`6978c6d`](https://github.com/pithy-sh/pithy/commit/6978c6d10dc231a6f0b9fe114902433bc209f031), [`8b9c185`](https://github.com/pithy-sh/pithy/commit/8b9c185a6a9ca6f4a0cbfcdb89632cd0091fc65e), [`1c9c17d`](https://github.com/pithy-sh/pithy/commit/1c9c17d41cb1661cb86b5ad392bad70f5d786caf), [`fc5ccac`](https://github.com/pithy-sh/pithy/commit/fc5ccac1e8d19689216c8b97db9624bd0e5b6203), [`ae158a1`](https://github.com/pithy-sh/pithy/commit/ae158a1e3103577de9f9e3fb55d7727b4851ef54), [`61a99b9`](https://github.com/pithy-sh/pithy/commit/61a99b9457abaf150a4b0603b1ce597d1a72f489), [`e75c46c`](https://github.com/pithy-sh/pithy/commit/e75c46c5cea94b8f9175a68b5027324ba89a8155), [`1f6517f`](https://github.com/pithy-sh/pithy/commit/1f6517f82c431a61edbe05c46ebb2397fd529dd6), [`1fd60e4`](https://github.com/pithy-sh/pithy/commit/1fd60e43b8dc6947e1e12551981924725894f303), [`30c0c5a`](https://github.com/pithy-sh/pithy/commit/30c0c5ab52e89c535f4dd92d64a66320850480b8), [`e79ccba`](https://github.com/pithy-sh/pithy/commit/e79ccbab8a85dc3b51d0ffd13a082563aa548c9b)]:
  - @pithy-sh/cloudflare@0.6.0
  - @pithy-sh/core@0.11.0

## 0.4.0

### Minor Changes

- [#740](https://github.com/pithy-sh/pithy/pull/740) [`2a4e096`](https://github.com/pithy-sh/pithy/commit/2a4e0960fc4d6417f12de30a6b8fe6b7920d16c7) Thanks [@kingmesal](https://github.com/kingmesal)! - Pithy can be built on by an agent team. `/plugin install pithy@pithy` adds one to Claude Code, a server, a web client, a mobile client and a runner, each on the model you choose, and when it finds something the kit cannot do, it files the issue. Every route now has a published OpenAPI contract, so a client in any language calls Pithy the same way.

### Patch Changes

- [#714](https://github.com/pithy-sh/pithy/pull/714) [`2bcc71a`](https://github.com/pithy-sh/pithy/commit/2bcc71a229e96536a734e9db12ea901d58abbbc4) Thanks [@kingmesal](https://github.com/kingmesal)! - The kit is built and tested on Bun 1.4.2. Running Pithy under Bun now takes 1.4 or later; Node is unchanged.
  
  An import that will not resolve now gets one remedy from every surface — `pithy.config.ts`, a capability loader, and the vite plugin alike — and is told to install only when installing can help. A bare import of an installed package with no entry there — an `exports` map with no `"."`, or none an import can use — is told so, by the package's name, rather than to install it. One whose `package.json` names an entry that is not on disk is told the package is unbuilt or its install is broken, and to rebuild or reinstall that package. So is a deep import its `exports` pattern maps to a file that is not there — every deep import of an unbuilt `@pithy-sh/*` package — shown as it was written on every runtime, never as a `dist` path; a mistyped path that only matches the pattern in a built package is told to correct the import. A package whose code contradicts its `"type"` is named as the package that will not load, rather than the config being told it threw or does not parse. The vite plugin reads Vite's own wording for both, so a config importing `@pithy-sh/core` or an unbuilt package is no longer told the config threw. `@pithy-sh/core/src/error/unresolved` is the one classifier (`unresolvedImport`, `packageLoadFailure`, `nodeModulesProbe`, `packageEntryProbe`, `exportedTarget`, `importingPackage`); `packageEntryProbe` now answers the package's manifest and what is on disk beside it, rather than a declared entry, and `@pithy-sh/core/src/naming/packageName` the one `packageOf`. `unresolvedKind` and `unresolvedSpecifier` are gone from `@pithy-sh/core/src/error/cause`, and `importingPackage` moved to `unresolved`.
  
  Workers AI runs again from outside a Worker. `runModel` posts to `/ai/run/@cf/...` with the model's slashes intact, and refuses a malformed model name before sending anything. A D1 query over REST is sent once and never retried, so a slow `CREATE TABLE` no longer fails as `table already exists`. The CLI hands wrangler the Worker's directory as `--cwd`, so `pithy deploy` works in a project that runs wrangler through `npx`.
  
  An at-rest rotation whose first read-back misses waits and tries again, instead of failing. On Cloudflare a `WorkflowStep` is an RPC stub, and `classifiedSteps().sleep` asked it for a method named `call`. It calls the step's own `sleep` now. Support classification calls the AI binding the same way. `pithy vector provision` waits up to five minutes for a metadata index, and calls it live only after three reads in a row list it under its own name and type. Ten seconds and one read were not enough: Vectorize took 97s on one run and more than 120s on the next.

- [#716](https://github.com/pithy-sh/pithy/pull/716) [`add483b`](https://github.com/pithy-sh/pithy/commit/add483bca549b18ff370f69c7b4308e4fd725727) Thanks [@kingmesal](https://github.com/kingmesal)! - Every command an error or a report names now runs as written, and every `provision --json` ends in one outcome.
  
  One builder, checked against the CLI's own command catalog, spells every `pithy` command an error, a report or a `fix` names: it names the Worker by its `apps/` directory, carries `--with-prerequisites` and the `--set` an option with no default needs, keeps the flags and values a rerun was given — `--json` included, and a caller's value shell-quoted exactly as it was passed, never refused as a placeholder — and never hands over a destructive or production command as a `fix` — that is said as a person's decision instead. A project with no Worker is told to create one first rather than handed a `pithy add` it would refuse.
  
  `pithy secrets provision` provisions every environment, production included, so it is never a `fix` either. `pithy doctor --json` gives `secretBindings.missing[].fix` as `null` for a value the kit composes, and `provision --json` carries `pendingSecretsRemedy` as that decision rather than as a command to run.
  
  `email`, `media`, `payments`, `storage`, `support` and `testers` `provision --json` now end in one outcome. A run that provisioned no environment writes only its error line, on stderr, and exits 3. Stdout is empty, where it used to carry a report. A run that went ahead writes only its report, and the report now carries `exitCode`. A script that read the report after an all-skipped run reads the error line instead.
- Updated dependencies [[`831e3f4`](https://github.com/pithy-sh/pithy/commit/831e3f4cf5e336094bf8f24ef74506bfda5f0282), [`2bcc71a`](https://github.com/pithy-sh/pithy/commit/2bcc71a229e96536a734e9db12ea901d58abbbc4), [`2a4e096`](https://github.com/pithy-sh/pithy/commit/2a4e0960fc4d6417f12de30a6b8fe6b7920d16c7), [`9ccb06d`](https://github.com/pithy-sh/pithy/commit/9ccb06d2ccb546ead2cc386dc6d9b5e7bec6a159), [`63dab50`](https://github.com/pithy-sh/pithy/commit/63dab50808d8a18a75bc281e4867e3c78b446bfb), [`c91dfae`](https://github.com/pithy-sh/pithy/commit/c91dfae2a3674835e5f222ac34f32d8976371fef), [`add483b`](https://github.com/pithy-sh/pithy/commit/add483bca549b18ff370f69c7b4308e4fd725727), [`c9606a3`](https://github.com/pithy-sh/pithy/commit/c9606a3bfbc2924a2530470e6676547ffabd8669)]:
  - @pithy-sh/core@0.10.0
  - @pithy-sh/cloudflare@0.5.0

## 0.3.2

### Patch Changes

- Updated dependencies [[`5a9588d`](https://github.com/pithy-sh/pithy/commit/5a9588db35a3c9bcb023f0065cec268238794f9a), [`53b2ec9`](https://github.com/pithy-sh/pithy/commit/53b2ec9cd66f7c54d7d3df82d18c9d41d6cb70f1)]:
  - @pithy-sh/core@0.9.0
  - @pithy-sh/cloudflare@0.4.2

## 0.3.1

### Patch Changes

- Updated dependencies [[`b9c624f`](https://github.com/pithy-sh/pithy/commit/b9c624fa227f23dbc97545a03544ef1af5bba182)]:
  - @pithy-sh/core@0.8.0
  - @pithy-sh/cloudflare@0.4.1

## 0.3.0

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

- Updated dependencies [[`b11d67b`](https://github.com/pithy-sh/pithy/commit/b11d67b4fe97ef0808ee031fcff7f92608370a4c), [`aa8b18a`](https://github.com/pithy-sh/pithy/commit/aa8b18a99f9cb17486d34880e83c9b874f6c202d)]:
  - @pithy-sh/cloudflare@0.4.0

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
  - @pithy-sh/cloudflare@0.3.1

## 0.2.6

### Patch Changes

- [#629](https://github.com/pithy-sh/pithy/pull/629) [`0af7119`](https://github.com/pithy-sh/pithy/commit/0af7119842e77db3cf3b45bb982660e502b86313) Thanks [@kingmesal](https://github.com/kingmesal)! - Every capability reports the package that supplies it, beside the version it already reported. `GET /control-plane/manifest` carried a version per capability and no package name, and a version is only actionable joined against a release feed keyed by package — so a client had to derive one from the capability's name. `@pithy-sh/<name>` is right for most capabilities and wrong for the one that matters: the seam is named `controlplane` and ships inside `@pithy-sh/core`, so the guess asked about a package that has never been published, the join came back empty, and empty is indistinguishable from *up to date* for the most frequently released package in the feed. Each capability now sets `package` from its own generated `PACKAGE_NAME`, stamped from its own `package.json` — never derived from `name` by the framework, because a capability name and a package name are different kinds of thing and one package may ship more than one capability. `package` and `version` are null together, which is the adopter's own `app` capability: a name, no package, no version. The field is optional on the wire, so a manifest produced by a Worker deployed before this parses whole and reads as null, and a client falls back to whatever it guessed before rather than losing every pane over one key. A repo-wide gate enumerates the capability packages from the source tree and fails when one declares a package that is not its own `package.json` name, or reads the constant from a sibling. That second half asks where the import lands — it resolves the specifier against the capability's own directory and requires the result to be that package's `src/version.generated` — rather than matching the spellings a well-behaved import has. Matching shape cannot hold this claim: `.` is an ordinary character in a directory name, so a `..` segment is indistinguishable from a descent, and `../../core/src/version.generated` satisfies every pattern written to exclude exactly it.
- Updated dependencies [[`0af7119`](https://github.com/pithy-sh/pithy/commit/0af7119842e77db3cf3b45bb982660e502b86313)]:
  - @pithy-sh/core@0.7.3
  - @pithy-sh/cloudflare@0.3.0

## 0.2.5

### Patch Changes

- [#604](https://github.com/pithy-sh/pithy/pull/604) [`fc8e142`](https://github.com/pithy-sh/pithy/commit/fc8e142e382e3257e2da800869d958ec20c360d1) Thanks [@kingmesal](https://github.com/kingmesal)! - A Secrets Store binding is its key in SCREAMING_SNAKE_CASE.
  
  `pithy secrets provision` wrote `"binding": "email-link-signing-key"` into `wrangler.jsonc`. A binding is an environment name, and environment names are capitals. The kit read and wrote a `cf-secrets-store` secret's registry key as its binding, verbatim, which went unnoticed while every such key happened to be in capitals — until [#596](https://github.com/pithy-sh/pithy/issues/596) moved the kebab-case link-signing key into the store.
  
  `secretBindingName` in `@pithy-sh/secrets` derives the binding now: every character that is not an ASCII letter or digit becomes `_`, then the whole is uppercased. `email-link-signing-key` binds as `EMAIL_LINK_SIGNING_KEY`, and `CLOUDFLARE_API_TOKEN` as itself. No word boundary is guessed, so a camelCase key is not split. The stanza writer, doctor's stanza check, the runtime reader, `.dev.vars` generation and the email host's template and env schema all go through it. The Secrets Store entry keeps the key's name: `<project>-<env>-email-link-signing-key`.
  
  `defineSecretRegistry` and `aggregateSecretRegistries` refuse two store secrets that derive one binding, and a key whose binding would start with a digit. Two Workers whose secrets derive one binding get neither value in `.dev.vars`, and `pithy dev` names both secrets and both Workers. `pithy provision --json` and doctor's `secretBindings` findings carry the `secret` beside its `binding`, and a remedy names `pithy secrets create <secret>`.

## 0.2.4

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

- [#601](https://github.com/pithy-sh/pithy/pull/601) [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy email deprovision` and `pithy support deprovision` tear down one named environment, and leave what every environment shares to the last one.
  
  Both walked every declared environment. A run meant for staging removed production's email worker, or its classification worker. `email deprovision --suppression` from staging deleted the suppression list production binds. `support deprovision --storage` deleted the one support bucket, every environment's history in it, and `--routing-zone` stopped production's inbound mail.
  
  - **`--env` is required.** No default, no "all". With none, or one the project does not declare, it refuses before any credential is read and lists the environments it could act on. The same refusal the secrets, storage and media teardowns give.
  - **A shared part goes with the last environment.** `--suppression`, `--storage` and `--routing-zone` refuse while another declared environment still runs the capability's worker, naming it, before anything is deleted. The rule is `assertSharedLeavesLast` in `@pithy-sh/secrets`' `scope`, beside `deprovisionTarget`.
  - **The suppression list is still counted.** A list holding rows needs `--destroy-retained <n>` as before. The bucket's confirmation is `--storage` itself: R2 objects are not counted.
  - **`--json` carries `env`** on both.
  
  `--env production` on any of the five teardowns is now answered with `prod`, rather than with a list that omits it.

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
- Updated dependencies [[`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`32186ff`](https://github.com/pithy-sh/pithy/commit/32186ff9efe385665496f1ecafe315f4e248ae3a)]:
  - @pithy-sh/core@0.7.0
  - @pithy-sh/cloudflare@0.3.0

## 0.2.3

### Patch Changes

- [#576](https://github.com/pithy-sh/pithy/pull/576) [`7d9a7c4`](https://github.com/pithy-sh/pithy/commit/7d9a7c48e26dffd9d1062af0b743049b967e78e1) Thanks [@kingmesal](https://github.com/kingmesal)! - A release now publishes what it built.
  
  `release:local` never ran a build. It versioned the packages and published whatever `dist/` was lying in the checkout, so the 2026-09-14 release put twenty-two packages of weeks-old compiled code on npm under fresh version numbers — and `@pithy-sh/organization`, never built in that checkout at all, with no `dist/` and every deep import resolving to nothing.
  
  This is those twenty-two, republished from a build. Nothing in the source changed; the artifact did.
  
  The release builds now, after the bump and before the publish, and packs every tarball through the gate CI already ran. `packFaults` gains the one question a tarball can answer about how old its build is: the version compiled into `dist/version.generated.js` must be the version being published.
- Updated dependencies [[`7d9a7c4`](https://github.com/pithy-sh/pithy/commit/7d9a7c48e26dffd9d1062af0b743049b967e78e1)]:
  - @pithy-sh/cloudflare@0.2.3
  - @pithy-sh/core@0.6.1

## 0.2.2

### Patch Changes

- [#573](https://github.com/pithy-sh/pithy/pull/573) [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2) Thanks [@kingmesal](https://github.com/kingmesal)! - Inviting an address that already holds an offer is one transaction, not two statements.
  
  `invite()` canceled the standing offer and inserted the new one in two separate awaits. Two concurrent invitations to one mailbox — a double-clicked Send, a retried POST — both found nothing to supersede and both inserted. The partial unique index underneath refused the second, so the table stayed correct, but the caller that lost got a raw constraint violation: a 500 on an ordinary action.
  
  Both statements now go into one `d1.batch`, which D1 runs as a transaction, the same way `acceptInvitation` already did and for the same reason. The later of two concurrent invites supersedes the earlier and both callers get the offer they asked for. The index stays underneath as the backstop for a writer that never came through here.
  
  Two migrations also now drop every index they create, matching the fourteen that already did — `@pithy-sh/organization` created six and dropped none, `@pithy-sh/secrets` created one and dropped none. SQLite takes an index with its table, so this changes nothing at runtime; what it changes is that a `down` reads as the inverse of its `up` in every capability, and a new test across the whole tree fails when one stops.
- Updated dependencies [[`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2), [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2), [`afc4235`](https://github.com/pithy-sh/pithy/commit/afc4235968d9d6b31470a356da1a95936a6fe98c), [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2)]:
  - @pithy-sh/core@0.6.0
  - @pithy-sh/cloudflare@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies [[`0657549`](https://github.com/pithy-sh/pithy/commit/0657549d250a2f97c591d7ab1336f0e019d72831)]:
  - @pithy-sh/core@0.5.0
  - @pithy-sh/cloudflare@0.2.1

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

## 0.1.7

### Patch Changes

- [#540](https://github.com/pithy-sh/pithy/pull/540) [`231b726`](https://github.com/pithy-sh/pithy/commit/231b72603b284c139e00eab92a52af34a7e86bd3) Thanks [@kingmesal](https://github.com/kingmesal)! - A `json` secret has two stored forms, `pithy turnstile provision` wrote one of them into the other's destination, and a value its own registry refuses is now refused at the write.
  
  `turnstile provision` serialized the widget secret once and handed the same string to both destinations. One of them wanted it. The dev secrets file did not: it states a `json` secret's **own structure**, so what landed there was a JSON string containing JSON — and `TurnstileSecrets` is a `z.strictObject`, which refuses a string at the root. The writer exited 0 and printed `Test secret wired for dev and staging.`; the refusal arrived at the next `pithy doctor`, as *Secret 'turnstile-secret-keys' … failed validation at version '1'*, on a day unconnected to the run that caused it.
  
  **The fix is not "drop a `JSON.stringify`", and reading it that way would break the other two writes.** The two stores have opposite conventions, and both are correct for what reads them. A D1 row and a Secrets Store entry hold the **canonical string**: `validateSecretValue` produces it on the way in, `parseValue` does `JSON.parse` and *then* `schema.safeParse` on the way out. The dev secrets file holds the **structure**: `storedVersion` hands the value straight to `schema.safeParse` with no parse first, because that file is hand-edited and an adopter should write real JSON rather than an escaped string inside a string. `storedSecretValue` is the one conversion between them. So the secret now crosses the provisioning seam as a `TurnstileSecrets` object and each destination encodes for itself — which leaves no encoding for a writer to guess at, and is why the change is in the seam rather than at three call sites.
  
  **Only dev was ever affected.** Staging and production hold the canonical string, which is exactly what their store takes and what the middleware reads back; the original report could not check the runtime read path and assumed the worst, and the worst was not the case. Nothing in a deployed environment needs repairing on account of this.
  
  **If a managed secret was deleted anyway, a re-provision will not put it back — and it will say `Done.`** `ensureProductionWidget` reuses the production widget by name, Cloudflare never returns an existing widget's secret, so `productionSecretWritten` is false and the production write is skipped. The run prints the line about widgets that already existed, and that line is the whole of the warning. Per environment: **dev** and **staging** come back from `pithy turnstile provision` alone, because both are wired with Cloudflare's published test pair and can be recomposed from nothing (dev's entry is `replace`d, then seeded by the next `pithy dev`). **Production** cannot be, and has two ways back: copy the widget's secret key from the Turnstile dashboard and pipe `{"visible":{"key":"…"}}` — the modes your config enables — into `pithy secrets create turnstile-secret-keys --env prod`, which keeps the sitekey and needs no redeploy; or run `pithy turnstile deprovision` then `pithy turnstile provision`, which recreates the widget with a **new sitekey** and therefore needs the front-end rebuilt with it.
  
  **And a value its own registry refuses now fails at the write, on both forms.** `initialDevSecret` is the composer every dev-file writer goes through and it holds the registry entry, so it runs the check `storedVersion` would have run later — the same schema, at the moment there is still something to fix. `CloudflareTurnstileProvisioner.writeManagedSecret` goes through `validateSecretValue`, the CLI-side validator `pithy secrets create` has always used and this writer alone skipped; the manager Workflow cannot be the validator, because a brand-new secret's registry entry is bundled into no deployed manager yet. Had either existed, this would have been a failed command the first time `turnstile provision` ran anywhere.
  
  The convention itself is written down now, in `dev/devSecretsFile.ts` beside the rule it belongs to, and pinned by a test that states both forms together and asserts each destination refuses the other's. Three write sites shipped this because the two halves were true in separate files and nothing joined them.
  
  The tests assert the stored value **as stored**. The coverage this replaces compared `writeDev`'s argument against `JSON.stringify({ visible: … })` — content, not encoding — so it passed over a value serialized twice and would have passed over one serialized once. A `JSON.parse` in an assertion is the test doing the work the reader will not do.
- Updated dependencies [[`231b726`](https://github.com/pithy-sh/pithy/commit/231b72603b284c139e00eab92a52af34a7e86bd3)]:
  - @pithy-sh/cloudflare@0.1.7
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

- [#531](https://github.com/pithy-sh/pithy/pull/531) [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5) Thanks [@kingmesal](https://github.com/kingmesal)! - A constant a browser-facing schema quotes lives in a module that imports nothing.
  
  Two numbers and one string moved, for one reason. `SIGNED_WEBHOOK_MAX_TOLERANCE_SECONDS` was exported from `core/src/http/signedWebhook.ts` — a Hono middleware, which reaches `PithyHonoEnv` and from there the whole Worker graph. `payments/src/config/config.ts` interpolates that number into a `.describe()`, so importing it pulled `hono`, `kysely`, `kysely-d1` and `@cloudflare/workers-types` into `payments/src/http/schemas.ts` and `responses.ts` — the two halves of a route contract a management client validates **in a browser**, where none of those exist. `MASTER_KEY_BINDING` did the same one package over: `secrets/src/registry.ts` reached it in `env/bindings.ts`, which declares the `D1Database` the binding resolves to, and `secrets/src/http/responses.ts` reaches the registry.
  
  Both are leaves now — `core/src/http/webhookWindow.ts` and `secrets/src/env/masterKeyBinding.ts` — and **nothing in either may import anything**. That is the whole rule, and it is what makes the constant importable from a request schema, a config schema, a verifier and a Worker alike. Import from the new path: the old modules import these values, they do not re-export them.
  
  `tooling/browser-scopes` is what caught it, on the same walk that catches a Workers global read off the global scope. It is why a browser reading a customer's Worker does not need to be told which of the kit's own modules it may name.

- [#531](https://github.com/pithy-sh/pithy/pull/531) [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5) Thanks [@kingmesal](https://github.com/kingmesal)! - A freshness window that is not a number is refused, rather than honored as no window at all.
  
  Security: a webhook tolerance of `NaN` or `Infinity` removed replay protection instead of widening it. `skew > NaN` is `false`, so a correctly signed delivery of any age verified — a captured Stripe or Paddle webhook replayed indefinitely, and a captured Google Play Pub/Sub push token did too. The realistic source was never a hostile caller: `Number(env.STRIPE_WEBHOOK_TOLERANCE)` on a variable that is unset or misspelled is `NaN`, TypeScript types it `number`, and each layer below re-applied its own default with `??`, which catches `undefined` and never `NaN`. The same shape sat one operand over in Apple's chain check: an invalid clock made `at < notBefore` and `at > notAfter` false alike, so every certificate in a chain passed the check that says a certificate is still in date. Two `@pithy-sh/secrets` numbers failed the same way — a non-finite `secretsCacheTtlSeconds` made the shared secrets cache never expire, serving a rotated-out secret for the life of the isolate, and a `ROTATION_INTERVAL_DAYS` that did not parse made at-rest master-key rotation never come due, silently, on every cron tick.
  
  **What to check.** Anywhere a number or a clock reaches one of these knobs from an environment variable, a computed value, or anything other than a literal: `toleranceSeconds` on `requireSignedWebhook` / `verifySignedWebhook` / `checkSignedWebhook`, `toleranceSeconds` on `stripeRail`, `freshnessSeconds` on `paddleRail`, `paddle.webhookFreshnessSeconds` in `pithy.config.ts`, `clockSkewSeconds` on `verifyGoogleOidcToken`, `now` on `verifyCertificateChain`, `secretsCacheTtlSeconds` on the `secrets` capability, and the `ROTATION_INTERVAL_DAYS` var on the secrets manager Worker. A project whose webhook endpoints have accepted deliveries that predate their own tolerance should treat those deliveries as unbounded in age and lean on the uniqueness key rather than the window — `@pithy-sh/payments` records every delivery under `UNIQUE (rail, providerEventId)`, which is absolute and was never affected.
  
  Each of those is now checked before anything is compared, and refused rather than clamped. The freshness window gained a ceiling with it: `SIGNED_WEBHOOK_MAX_TOLERANCE_SECONDS` (3600), because a tolerance is a replay window in the plainest possible units and every second of it is a second longer a capture keeps working. `@pithy-sh/secrets`' cache lifetime gained `MAX_SECRETS_CACHE_TTL_SECONDS` (3600) on the same argument, and for a second reason: there, `Infinity` is only the loud spelling of a pin, and an hour written in the milliseconds the option is not measured in outlives any isolate.
  
  **Every refusal is `core/internal`, and it now stays `core/internal` all the way out.** A misconfigured endpoint is our fault, not the sender's, and the payments webhook guard was catching these and re-rendering them as `payments/webhook_unverified` — a 401 telling an operator to check the signing secret, over a number we wrote, plus an audit row claiming a forgery had arrived when none had. That is worse than silence: it names a culprit, and the culprit is us. The guard's pass-through set now carries `core/internal`, `core/upstream_failed` and `core/upstream_timeout` beside the two `payments/*` codes that were already there, so a 500-class code keeps its status and its meaning — *read our logs*. The client boundary is unchanged: these still leave through `clientError`, which strips `action` and `detail`, so the sender learns a status and a bland message and the knob's name reaches only the terminal, the `--json` line and the log.
  
  **Where the refusal fires is a blast-radius decision, and it lands on the route rather than on boot.** `paddle.webhookFreshnessSeconds` is deliberately *not* bounded in `PaymentsPaddleSettings`: that schema parses at module scope, so refusing there refuses the whole Worker — every route, including the ones that have never heard of Paddle — for one webhook knob, and a project that had legitimately set a wider window would have met that as a dead deployment on a patch upgrade. The bound is enforced in `verifyPaddleSignature` instead, which is the only path that compares the number and cannot be reached around, so an over-wide window costs the Paddle webhook endpoint alone while Paddle keeps redelivering. Fail closed, for one route. The shape checks stay where they were: a `NaN`, a fraction or a negative is still refused by the config schema, as it is for every numeric field in the kit.
  
  **A fifth instance, in `@pithy-sh/leaderboard` — and it fails both ways.** `LEADERBOARD_LOCK_STALE_MS` is an operator-typed wrangler var the rank-refresh Workflow read as `Number(env.…)` and handed straight to the advisory lock's takeover clause. **Zero or negative fails open**: `staleBefore` lands at or after `now`, the `WHERE acquiredAt < staleBefore` is then true of *every* row including a fresh one, and each cron fire steals the lock from the instance still holding it — at-most-one is gone, two refreshes interleave their chunked rank writes, and every board reads as ranked while its ranks are duplicated and gapped. **`NaN`, `Infinity` or a value past the JS date range fails obscurely**: the horizon becomes an Invalid Date, `SQLiteDate`'s encode side refuses it, and a `ZodError` reading *"expected date, received Date"* leaves `acquireRefreshLock` outside any Workflow step and kills the run on every fire, naming nothing. `requireLockStaleMs` now refuses anything that is not a whole number of milliseconds from 1 to `MAX_LOCK_STALE_MS` (one day), as `core/internal` with the var named in the action line — checked inside `acquireRefreshLock`, which is the only thing that reads the number and cannot be reached around, and again where the string becomes a number so the refusal can name the var. The ceiling is not decoration: the default written in the wrong unit is forty-one days of a crashed instance's lock never being reclaimed, which is boards that quietly stop moving.
  
  **The operator's remedy now reaches a surface.** Every refusal above carries an `action` naming the variable to fix, and in a deployed Worker that `action` reached *nothing*: `clientError` strips it on the way to the wire — correctly, and that has not changed — the terminal renderer is a CLI surface no Worker runs, and the request produced exactly one record, the access log line reading `status: 500`. So the refusal was right and invisible, which is the unfollowable-action defect one layer out. `createBackend` and the email host now register `loggingErrorHandler` (`@pithy-sh/core/src/logger/errorHandler`) instead of the bare `pithyErrorHandler`: it writes the fault to the request logger with its full payload — `action` and `detail` included, correlated by the `request`/`method`/`path` fields already bound — and then renders the identical response. It lives on the logger's side of the boundary rather than inside `error/http.ts`, because `logger/boundary.test.ts` gates that the client-facing error surfaces never import the logger, and that decision is deliberate; the encoder is imported *by* the logging handler, never the other way round. **A 5xx logs at `error` and a 4xx at `debug`** — a 4xx is the caller's, its status is already in the access log line, and an unauthenticated caller must not decide how much a Worker writes. `pithyErrorHandler` stays exported for an app with no logger seam.
  
  **And a gate, so there is no sixth.** Two deliberate sweeps missed two instances, so `packages/cli/src/ci/environmentNumbers.test.ts` fails the build instead of relying on a reader: every `Number(env.…)` / `parseInt(process.env.…)` in shipped source must be the *whole* of one argument to a named function declared there as refusing a value it cannot compare, and each declared row is itself checked for still having a finiteness check and a throw — an allowlist that cannot rot into a rubber stamp. It says plainly what it cannot catch, which is most of the space: a value that is already numeric when it arrives (a Zod-parsed config field, a JSON var, a D1 column, a function parameter — `secretsCacheTtlSeconds` and `verifyCertificateChain`'s `now` would both be invisible to it), a comparison built from two unvalidated numbers, anything computed, `env` reached under another name, and unary `+`. It catches exactly the shape that shipped five times.
- Updated dependencies [[`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5)]:
  - @pithy-sh/core@0.3.0
  - @pithy-sh/cloudflare@0.1.6

## 0.1.5

### Patch Changes

- Updated dependencies [[`ac4db92`](https://github.com/pithy-sh/pithy/commit/ac4db92f6549c57c88b68d68eccaa552480ec437)]:
  - @pithy-sh/core@0.2.0
  - @pithy-sh/cloudflare@0.1.5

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

## 0.1.2

### Patch Changes

- [`b8673f3`](https://github.com/pithy-sh/pithy/commit/b8673f3a08377ecaff9f43aad600d6aae0660ef4) Thanks [@kingmesal](https://github.com/kingmesal)! - Every package installs from npm. Twenty of them did not.
  
  `0.1.0` and `0.1.1` published their dependencies on sibling packages as `workspace:*`. That is a Bun, pnpm and yarn convention, and **npm does not implement it** — measured both ways, `npm pack` leaves it verbatim from the package directory and from the repository root with `-w`. Changesets publishes through `npm publish`, so the range reached the registry unrewritten and no resolver could do anything with it. `bun add @pithy-sh/cli` failed before installing anything. Only `core` and `ui-react` worked, because they depend on no sibling.
  
  Internal dependencies now carry a concrete range, which Changesets already maintains across releases, and which still resolves to the workspace locally — a package's siblings link exactly as before.
  
  **Nothing in this repository could have caught it.** Every test here runs inside the workspace, where `workspace:*` resolves perfectly; the range is only wrong once it leaves. So the check moved to where the evidence is: `verify-published` now extracts the manifest from a real tarball rather than reading the one on disk, and fails on a workspace range in anything a consumer installs. A devDependency keeps it, because a consumer never installs one.
- Updated dependencies [[`b8673f3`](https://github.com/pithy-sh/pithy/commit/b8673f3a08377ecaff9f43aad600d6aae0660ef4)]:
  - @pithy-sh/cloudflare@0.1.2
  - @pithy-sh/core@0.1.2

## 0.1.1

### Patch Changes

- [`dfda7b2`](https://github.com/pithy-sh/pithy/commit/dfda7b25c897f3fe30ad7d498dde1216a25edc09) Thanks [@kingmesal](https://github.com/kingmesal)! - Released from CI, with provenance.
  
  Every package's first release was cut from a laptop, and a laptop has no OIDC identity to attest with — so `0.1.0` carries no provenance. This one is built and published by the release workflow over npm trusted publishing, so `npm audit signatures` can verify each tarball came from this repository, from `main`, from the workflow that claims it.
  
  No code changed. The difference is what an adopter can prove about what they installed.
- Updated dependencies [[`dfda7b2`](https://github.com/pithy-sh/pithy/commit/dfda7b25c897f3fe30ad7d498dde1216a25edc09)]:
  - @pithy-sh/cloudflare@0.1.1
  - @pithy-sh/core@0.1.1

## 0.1.0

### Minor Changes

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - Secrets get their own dev file, versioned exactly as they are stored.
  
  `.dev.vars` carried two namespaces with nothing to tell them apart: wrangler's `UPPER_SNAKE` env bindings and the Secrets Store's kebab `<capability>-<what>`. Both conventions are right in their own namespace, and sharing one file made each look like a mistake.
  
  `@pithy-sh/secrets` now ships the format and the machinery behind the dev secrets file: a Zod schema for the file, a loader that validates it at the boundary, and a seeder that derives every secret's destination from the registry's `backend` — a `d1` secret becomes an encrypted row in the local `SECRETS` D1, a `cf-secrets-store` secret comes back as the `.dev.vars` line the CLI should write. Nothing in the file names a destination, so the file and the registry cannot disagree.
  
  Every value is a full `{ currentVersion, versions }` envelope, never a bare value. That is what makes the format unambiguous: with optional envelopes a JSON-valued secret's own object cannot be told apart from an envelope without a marker or a heuristic. It also matches what is actually stored, so dev stops being a shape production never sees.
  
  Seeding is idempotent. A secret already stored with the value the file states is left untouched — no re-encrypt, no `updatedAt` churn — and a secret already in the file is never re-minted, because a fresh session key invalidates every live session. A registry entry with `devValue` that the file has no value for is minted, seeded, and returned for write-back as a version-1 envelope.
  
  A malformed file, a bad envelope, or a value that fails its registry schema is a `validation/invalid_input` naming which secret and what to do. No value ever reaches the message, the action, or the detail.

- [#254](https://github.com/pithy-sh/pithy/pull/254) [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729) Thanks [@kingmesal](https://github.com/kingmesal)! - A project declares which environments it has, and three parts of the CLI stop guessing.
  
  Nothing said. The set existed only as `env.<name>` stanzas in each Worker's `wrangler.jsonc` — per Worker, so two Workers in one project could disagree with nothing reconciling them — while `ManagedEnvironment` held a closed enum of `staging` and `prod` and `seed.productionEnvironments` invited a project to name a third. An adopter adding `env.live` got `pithy migrate --env live` working, `<project>-live-db` created, and `pithy secrets provision` skipping it: no master key, no manager, no store entry, silently, until the first request.
  
  The root `pithy.config.ts` now carries `environments`, defaulting to `["staging", "prod"]`. `pithy init` asks with that default — one keypress for the common case, and no line written into the config, because a declaration that repeats the default says nothing. A non-interactive `init` takes the default and is byte-for-byte what it always was. The list is ordered, least-production first: that is the order provisioning walks, and the last entry is the one a `global` account-level secret is written through, which used to be the literal `prod` even for a project that had none. `dev` cannot be declared — it is local, it is the top-level wrangler stanza, and it always exists. `global` stays reserved.
  
  **Declared and managed are one set, deliberately.** `ManagedEnvironment` is no longer a closed enum; it is the declaration. The cost is named rather than hidden: everything that iterates the set multiplies with it, and the largest item is a manager Worker per environment with its own rotation cron, so a project declaring five environments gets five managers. The alternative — a second, smaller "but only these are managed" list — is the bug restated, because an environment that deploys and is not managed is one whose secrets have no master key, which is exactly the silence `live` was already in. So declaring an environment is what costs a manager, and that is the one decision, in the one place `pithy doctor` can see it.
  
  `--env` refuses an environment the project does not declare, by name, listing the ones it does. `pithy init` and `pithy worker add` generate each Worker's `env.<name>` stanzas from the declaration rather than a hardcoded pair, with their binding arrays empty — a stanza that asserts nothing is the honest shape, and an existing project's scaffolded stanzas keep working untouched.
  
  **A fresh `init` still writes those stanzas**, and that is a decision with a reason in the source. `pithy add <capability>` writes bindings into the stanzas that exist and creates none, so a project scaffolded without them would have its very next `pithy add auth` bind `dev` alone and leave staging and prod silently unbound — a worse silence than the one this closes. Provisioning owning the stanza is right and is the follow-on work.
  
  `pithy doctor` gains an `Environments:` block and an `environments` key in `--json`. It reports a Worker whose stanzas disagree with the declaration, and — separately, because the remedies are opposite — a declaration changed **after** provisioning: an undeclared stanza still carrying resource ids. That one is never applied. `<project>-<env>-<thing>` is recomputed and never stored, so changing an environment name does not rename a database; it orphans it, exactly as renaming `name` does. The report names the ids and stops. A stanza whose bindings carry no ids is read as not provisioned rather than as broken.

- [#288](https://github.com/pithy-sh/pithy/pull/288) [`30c6404`](https://github.com/pithy-sh/pithy/commit/30c6404bfe7b17821daf4ec9458b56939866aa14) Thanks [@kingmesal](https://github.com/kingmesal)! - Secrets recorded everything about a rotation and let nobody read it.
  
  `pithy_secrets_rotations` has carried when a secret was rotated, whether it succeeded, what triggered it and who did it since `0001_init`, and `pithy_secrets_system_secrets` has carried `createdAt`, `updatedAt`, `keyVersion` and `valueType` beside it. No reader touched either, and the capability declared no `adminRoutes` — so the only way to see any of it was `pithy secrets ls` on an operator's own machine, and an owner could not be told a secret was overdue. **No migration; the schema was right and only the door was missing.**
  
  Two reads, one scope, under `admin/`:
  
  - `GET {base}/admin/status` — every declared secret: `name`, `backend`, `valueType`, `rotatable`, `keyVersion`, `createdAt`, `updatedAt`, `lastRotatedAt`, `rotationCount`, `rotateEveryDays`, `overdue`.
  - `GET {base}/admin/status/:name/rotations` — one secret's attempts, newest first: `startedAt`, `completedAt`, `status`, `trigger`, `rotatedBy`.
  
  **`secrets:status:read` is its own scope**, granted separately at connect. The read discloses no value and is sensitive in a different way: which credentials a project holds, which are stale, and which no automation will ever rotate is a map of where to push. An adopter must be able to grant a users pane without also granting that.
  
  ## The response type cannot express a value
  
  Not omitted by a projection — **absent from the type**, so widening it is a compile error. Four layers, because each catches what the others cannot: the queries name their columns, so `encrypted_value` and `iv` never reach the Worker's memory; rows are parsed through Zod objects, so a later `selectAll()` still discloses nothing; `SECRET_STATUS_CARRIES_NO_VALUE` and `SECRET_RESPONSES_CARRY_NO_VALUE` fail the typecheck if a banned field appears; and `status.test.ts` asserts the exact field sets, so *any* new field — not only a banned one — has to be argued for by somebody editing a list.
  
  `errorMessage` and `metadataSnapshot` are refused, and they are the interesting ones. Both exist on the table and neither is exposed: they are free text written at a failure site, which is exactly where a value gets pasted by accident. A failed rotation still reports — `status` says `failed`, which is the fact an owner acts on. If a reason is ever wanted it is a code, not the message.
  
  There is no route that reads a value and no scope that could grant one. The reason a secret is encrypted under a key only the customer's Worker holds is that no third party has a path to the plaintext; a route here would be that path, in every deployment, whether or not anybody granted it.
  
  ## Never rotated is not zero
  
  `lastRotatedAt: null` means never rotated, and a screen can tell it from rotated long ago. `createdAt: null` means nothing is stored under that name here — which is why `backend` is reported, since a `cf-secrets-store` secret never has a row in this database and its nulls would otherwise be unreadable. `overdue: null` means the question has no answer: no cadence declared, or nothing to measure from. False would have claimed the secret was fine, which is a more comfortable answer than "nobody has said what fine is".
  
  A failed rotation never advances freshness — the aggregate takes the newest *successful* completion, not the newest attempt.
  
  ## `rotateEveryDays`, so overdue is a fact rather than a guess
  
  A registry entry may now declare its own rotation cadence. An age is a number; whether that age is late is a policy, and the policy belongs beside the secret — ninety days is unremarkable for a session signing key and a long time for a live payment key. Without it every client picks its own threshold, they disagree, and the one an owner happens to be looking at decides whether they are told.
  
  It is independent of `rotatable`, deliberately. `rotatable` says what automation may do; this says what the organization expects, whoever performs it. A `rotatable: false` third-party key is precisely the case where no tooling will ever help, so refusing the declaration there would silence the secrets that most need saying — and a `rotatable: false` secret reports identically to a `rotatable: true` one in every field.
  
  ## What the listing covers
  
  Every **composed** capability's secrets, from the combined registry `compose` already aggregates — auth's signing key, email's link key — not only the ones the adopter typed. Keyed entries are excluded: a keyspace has no single value and its members are per-tenant rows, so listing them would turn a status read into a tenant enumeration. Stored rows no registry entry names are excluded for the same reason, and the whole-store at-rest key rotation's sentinel falls out with them — it is an event about the store, not about a secret. Both routes are audited: nothing changes on a read, so without the trail a credential enumerating somebody's secret estate leaves no trace anywhere.

- [#283](https://github.com/pithy-sh/pithy/pull/283) [`e38b5ff`](https://github.com/pithy-sh/pithy/commit/e38b5ffefcf9a48e61a34da8811188bee3ea74c9) Thanks [@kingmesal](https://github.com/kingmesal)! - Seal the secret's name into its ciphertext, so a moved row does not open.
  
  The `d1` store's AES-GCM envelope bound no authenticated data, so a ciphertext was valid under the master key alone: one lifted from a row and written into another decrypted cleanly, and the envelope had no opinion about whether it belonged there. Everything deciding which secret a caller got was the query above it, and a bug there was a disclosure rather than a failure.
  
  `encryptValue` and `decryptValue` now bind the secret's **stored name** — for a keyspace member, the whole `<entry>/<key>`, so one tenant's credential does not open under another tenant's key. The check happens inside the primitive and holds however the query above it is later rewritten. A mismatch is a `secrets/crypto_failed` `PithyError` whose `detail` names the context the decrypt was attempted under; the public message stays generic, because GCM cannot tell a wrong name from a wrong key and pretending otherwise would be an oracle.
  
  The name is what is bound because it is the row's identity and nothing renames it: a rename is a `put` under the new name plus a `delete` of the old, which re-seals through the plaintext. `UPDATE ... SET name` in SQL leaves a row nothing can open — the property working, not a regression.
  
  **Ciphertexts written before this do not open.** No compatibility path, no unbound fallback: nothing is published and no adopter holds production values, so accepting an unbound ciphertext would buy nothing and leave the hole permanently reachable. Any dev or staging store seeded before this upgrade must be re-seeded.
  
  Both signatures changed. `encryptValue(config, name, plaintext)`, and `decryptValue(config, name, envelope)` takes the `{ encryptedValue, iv, keyVersion }` row shape rather than three positional strings — so the name cannot be transposed with the IV at a call site.

- [#297](https://github.com/pithy-sh/pithy/pull/297) [`27be7e1`](https://github.com/pithy-sh/pithy/commit/27be7e18ec4b014ab9a45785ae34802920c7ccc0) Thanks [@kingmesal](https://github.com/kingmesal)! - An app can store a credential it mints during a request.
  
  A keyspace models one credential per tenant, and nothing could write one. The sanctioned write was the manager Workflow the CLI dispatches, which is right for a secret an operator provisions and wrong for one an application mints on a request: a connect flow must return the public half in the same response that sealed the private one, and it cannot dispatch a Workflow and wait. The only in-Worker write was `SystemSecretsStore.put(keyedSecretName(name, key), …)` — a test utility standing in for an API. So adopters either reached past the capability or, as `pithy-sh/dashboard` did, hand-rolled an envelope and held the master key themselves.
  
  `putKeyed`, `rotateKeyed` and `deleteKeyed` are on the accessor an app already holds. They seal through the same AES-256-GCM envelope, bound to the same `<entry>/<key>` context as every other secret, into the same row — so at-rest key rotation picks a member up like anything else, which is tested against a real store rather than assumed. The promise resolving is the persistence guarantee: nothing is queued, so a caller that awaits it knows the sealed half is stored before it returns the half that depends on it.
  
  `putKeyed` creates and refuses an existing member. Create-or-replace would put "silently overwrite this tenant's live signing key" one typo away, and the loss is total and quiet. Adding a key while the old one still verifies is `rotateKeyed`, which appends a version and keeps the prior ones valid — the two-keys-during-rotation window `getKeyedVersions` exists to serve, and why a keyspace must declare `rotatable` to accept one. `{ replace: true }` is the explicit form for a credential that must not survive. `deleteKeyed` removes every version and the member's rotation history in one call, and is idempotent.
  
  Writes are audited as `secrets/member_written`, `secrets/member_rotated` and `secrets/member_removed`, with the member key as the event's `tenant` and nothing about the value anywhere. The codes are the capability's; the recorder and the actor come from the call site, because an accessor has neither and an event that cannot say who wrote a credential is missing the point.
  
  The manager Workflow is unchanged. This adds a form, it does not replace one.

- [`7eef492`](https://github.com/pithy-sh/pithy/commit/7eef492699697a1c964da9d54059caef54c51ff9) Thanks [@kingmesal](https://github.com/kingmesal)! - Put a capability's numbers on the manifest, so a client stops paying a round trip per count.
  
  A management client that wants to say "3 secrets need rotating" beside a rail had to call again — once per capability it wants a number from, against a customer's production Worker, on every screen load. The count is not the expensive part. The round trip is.
  
  A capability may now contribute a bounded health summary to its own manifest entry, declared alongside its routes with `defineCapabilityHealth`. `@pithy-sh/secrets` contributes one: how many secrets are past the cadence their registry entry declares.
  
  Three rules keep it from becoming a data API, and each is in the type rather than in a comment. **Scalars only** — a value is `number | string`, so a projection, a row, or a collection that grows with an adopter's data does not compile. **A closed vocabulary per capability** — the manifest carries the declarations beside the values, so a client renders a key it has never heard of from what the Worker says about it, and a value the declaration cannot name is refused before it reaches the wire rather than dropped. **Nothing that costs a table scan** — `cost` is `memory` or `indexed` and has no third member, so a value that would need one cannot state its cost and therefore cannot be declared.
  
  A withheld number and a zero are different facts. Each key names a scope the capability's own admin routes already require, checked at assembly — a scope no route requires is one an adopter is never offered at connect, so the number could never be granted, and that composition now refuses to boot. A connection without the scope gets `null` beside a non-empty `healthKeys`, never `0`, and the producer is not run at all.
  
  The seam is branded: only the factory can build a declaration, so nothing reaches a manifest unparsed.

- [`57c6df1`](https://github.com/pithy-sh/pithy/commit/57c6df11e5e553de8b034aba66db929dbd165c3e) Thanks [@kingmesal](https://github.com/kingmesal)! - A secret says where it comes from and how it is replaced.
  
  The registry has always known which secrets the kit cannot mint — no `devValue` — and nothing about how a human is supposed to get one. So `doctor` said *not set*, `secrets ls` said *not set*, and every client that wanted to say more carried its own table of names that went stale the moment a capability was added.
  
  Two axes, on the registry entry and mirrored into `pithy.manifest.json` as `secrets[]`, the route `devSecrets` already proved. **`origin`** is `minted`, `helped`, or `obtained`. **`rotation`** is `local`, `provider`, or `manual`. They are separate because neither follows from the other: a GitLab token is `obtained` and rotates by `provider`; an OAuth client secret is `obtained` and rotates only by a human. A Cloudflare account token is `helped` to create and `provider` to roll — one secret, two mechanisms, which is the case one axis cannot express.
  
  `SecretRecipe` is a union, not an enum, and `SECRETS_ENCRYPTION_KEYS` is why. It is minted — by `initialMasterKeyConfig` — and its value is an `EncryptionConfig`, so a recipe that knew only `random` would have failed to describe the first secret it was drafted around. `recipe: "encryptionConfig"` says both halves, and the entry still carries no `devValue`, because nothing arbitrary fills it.
  
  One axis, enforced. `defineSecretRegistry` refuses an origin without a rotation, a minted secret that does not rotate locally, a `devValue` without a random mint or a random mint without a `devValue`, and a structured mint on a text entry. `secrets()` now runs its merged registry through that check, so the master key is held to the rules every adopter's secret already was.
  
  A `documentation` link is `https:` and nothing else. `z.url()` accepts `javascript:alert(1)`, and this field is read out of `node_modules` and rendered as an anchor an operator clicks.
  
  An unrecognised issuer parses to `other` rather than failing, so a manifest written by a capability added tomorrow still renders in a client built today.
  
  Auth's four OAuth pairs now name the settings page a human goes to. Auth's session secret and email's link signing key declare the random mint they already performed. The secrets manager's Cloudflare token declares the permission groups `pithy token mint secrets` asks for, so nothing downstream repeats them.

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

- [`b1bf0fb`](https://github.com/pithy-sh/pithy/commit/b1bf0fbee38e1f2e3854b529502e8046f7327f49) Thanks [@kingmesal](https://github.com/kingmesal)! - A secret rotated and no client could see how, or ask for one.
  
  `[#322](https://github.com/pithy-sh/pithy/issues/322)` put `rotation` on the registry entry and `[#367](https://github.com/pithy-sh/pithy/issues/367)` shipped `pithy secrets rotate`, and neither reached a remote client. `SecretStatusView` carried eleven fields and `rotation` was not among them, so **no shape a management client could read said whether a secret rotates by `local`, `provider` or `manual`** — and `rotatable` is explicitly not the same question (`SECRETS_ENCRYPTION_KEYS` is `local` and `rotatable: false`; a payments credential is `rotatable: true` and rotates only by hand). A client's only conservative reading was to give every secret an instruction and none of them a control. There was also no `POST` anywhere in the package, so there was nothing for a management client's rotation to open.
  
  ## `rotation` on the status read
  
  `GET {base}/admin/status` now reports each secret's rotation declaration verbatim: the kind, the issuer, and the documentation page. `null` when the entry declares none, which is a different fact from `manual` — nobody has said, rather than somebody has said it takes a human.
  
  No value fits in any of it. A kind from a closed set, an issuer from a closed set, and a URL the schema holds to `https:`, copied from a registry entry `defineSecretRegistry` already validated. `SECRET_RESPONSES_CARRY_NO_VALUE` still holds, the exact-field-set tests still assert the whole shape, and the response sweep now names the three nested keys explicitly rather than deriving them. An issuer a client has never heard of parses as `other` rather than throwing, so a Worker newer than its reader still renders.
  
  ## `POST {base}/admin/status/:name/rotate`, behind `secrets:rotate`
  
  Its own scope, and that is the load-bearing decision. `scopeCovers` matches exactly, so a scope confers every route requiring it — a rotation behind `secrets:status:read` would have handed credential replacement to every adopter who ever wanted a status pane, retroactively and without being asked. It never enters a default grant either: `defaultGrant` classifies by route method, and every route requiring this scope is a `POST`.
  
  **A rotation supplies nothing, which is why this write can exist where create and update cannot.** A management client holds neither the adopter's registry nor their Zod schemas, so it could not write a value against the schema that governs it. A rotation's successor is produced *inside* the Worker — minted from the entry's own recipe, or returned by the rotator its registry entry carries — so no value crosses in either direction. The route takes no body at all.
  
  It answers `rotateSecretValue`'s outcome faithfully and per environment: `rotated` / `unchanged` / `unrecorded` / `failed`, with `recorded` and `stranded` named, `rolled` and `rollFailed` distinguishing *was rolled* from *may have been rolled*, and no field a value could sit in — `cause` is dropped at the projection, because an exception raised inside a rotator is raised in the one place a credential is definitely in scope. **200 for every status, including `unrecorded`**: throwing would render one sentence and drop `recorded` and `stranded`, which is the "all rotated" summary over a partial failure the whole design refuses.
  
  Every rotation opens a `pithy_secrets_rotations` row against the management client's own subject, before the roll, and closes it after — so *who rolled the production key on the twelfth* has an answer, a rotator that never returns still leaves a trace, and a rotated secret stops reporting overdue. Audited as `secrets/rotated`, the same code the CLI emits for the same act, `critical` on `unrecorded`.
  
  ## A Worker rotates less than the CLI does, and says so
  
  `pithy secrets rotate` runs in a process holding the project: the registry from source, a Cloudflare token, a dispatcher to every environment's manager. A Worker holds one environment's D1 and its own master key. So a `cf-secrets-store` secret (an account-level entry written through Cloudflare's API with a token an app Worker must never hold) and a `global` secret (identical everywhere by definition, and writing one environment would strand the rest under one name) are refused with the new `secrets/rotation_unsupported` (409), naming the command that can — before anything is called.
  
  So is a name this environment has never stored. `runWriteSecret` in `update` mode raises on a missing name, and reaching that raise *after* a provider roll would manufacture the unrecorded incident out of a configuration gap that cost nothing to check.
  
  `secrets/rotation_unsupported` is its own code because a client has three different things to render and only one of them is a mistake: *you may not* is a scope refusal, *it broke* is a fault, and this is neither — it is *run the command*. The free path is in `message`, since `action` is stripped at the HTTP boundary.

- [#46](https://github.com/pithy-sh/pithy/pull/46) [`1e8c8c7`](https://github.com/pithy-sh/pithy/commit/1e8c8c7f80ca5f3b96ad48c859c90ac264c6c3f3) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy secrets provision` now mints the secrets manager's own scoped Cloudflare API token and writes it straight into the Secrets Store. No more hand-created `.dev.vars` token. `@pithy-sh/cloudflare` gains a reusable account-token client — mint, roll, and delete account-owned tokens from a set of permissions — and the manager token is its first use. The bootstrap token needs `Account API Tokens Write`; a token that lacks it fails fast, with the reason.

- [`9b5f242`](https://github.com/pithy-sh/pithy/commit/9b5f242a1e522feb1f7c04d7357bcdbc590bce9d) Thanks [@kingmesal](https://github.com/kingmesal)! - New package: `@pithy-sh/secrets` — per-environment secret storage (CF Secrets Store or encrypted D1) with a worker-only master key, a singleton secrets manager per environment, automatic at-rest key rotation, and an environment-aware `pithy secrets` CLI that routes global secrets to every environment.

- [#100](https://github.com/pithy-sh/pithy/pull/100) [`0bb29e2`](https://github.com/pithy-sh/pithy/commit/0bb29e26617e3003ea1229415b623e0bb658f205) Thanks [@kingmesal](https://github.com/kingmesal)! - Every resource, secret, and token Pithy provisions is now named for your project, so two projects in one Cloudflare account can never quietly share — or destroy — each other's data.

- [#45](https://github.com/pithy-sh/pithy/pull/45) [`20c4f6c`](https://github.com/pithy-sh/pithy/commit/20c4f6c55b628318a700840ca9584b433eeaca3d) Thanks [@kingmesal](https://github.com/kingmesal)! - Secrets-manager workers now read the Cloudflare API token from the Secrets Store, and every secret — master keys included — is stored in one versioned format.

- [#55](https://github.com/pithy-sh/pithy/pull/55) [`3c011eb`](https://github.com/pithy-sh/pithy/commit/3c011eba0febe0f9c2a179388e48905beae17e1e) Thanks [@kingmesal](https://github.com/kingmesal)! - Secrets are now resolved once per worker invocation and shared across all capabilities, cutting redundant Secrets Store round-trips.

- [#53](https://github.com/pithy-sh/pithy/pull/53) [`3a65e71`](https://github.com/pithy-sh/pithy/commit/3a65e71641d23d34a73d0b73128c7c02f0e65410) Thanks [@kingmesal](https://github.com/kingmesal)! - `@pithy-sh/secrets`: every secret resolves through the one `secretsStore` reader, with the registry entry's `backend` the single place storage is decided. Local dev resolves every secret from `.dev.vars`; a deployed worker (identified by its `ENVIRONMENT` var) routes strictly by backend, so a `d1` secret is always read from the encrypted store and a stray plaintext binding can never shadow it. Deployed workers that read secrets must carry the `ENVIRONMENT` var (provisioning stamps it).

### Patch Changes

- [#133](https://github.com/pithy-sh/pithy/pull/133) [`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add secrets` wrote a config that could not load.
  
  `@pithy-sh/secrets` shipped no `src/index.ts`, so the import `pithy add` writes — `import { secrets } from "@pithy-sh/secrets/src/index"` — resolved to nothing, and every later `pithy` command failed on the config rather than on the cause. The package now has an entrypoint: the capability factory, the registry helper and its schemas, the two accessors, the table map. Nothing else. `pithy eject secrets` was broken by the same gap and works now too.
  
  A test in the CLI checks every catalog entry against the package it names — the file exists, and it exports the factory. The defect was invisible to both packages because each only ever looked at its own tree.
  
  `add`, `remove`, and `eject` now read the config's imports through one set of rules instead of three hand-built strings. The import is found by the name it binds and acted on by where it comes from: the package, any deeper path into it, or an ejected copy. `add` refuses, before writing anything, when the name is already bound to something else — it used to wire the registration anyway and let the adopter's own module answer as the capability.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - Six corrections to how the dev secrets file is read, written, and seeded.
  
  **An unreadable file is not an absent one.** The read answered `{}` for every errno. `ENOENT` is the only one that means "no secrets yet"; an `EACCES` or `EIO` merged into an empty base, and the file's real contents went with the next write. Both the read and the write path now refuse, naming the path and the errno and never a byte of the file.
  
  **A zero-byte file is no secrets.** It hard-failed `pithy add` with exit 1 while the write half of the same module was deciding empty content meant `{}`. One state had two answers.
  
  **Nothing is stored before it is persisted.** A minted value written to D1 before it reached the file was a row nothing explained: the next run found the file still without it, minted a different value, and overwrote the row — for a session secret, every live session invalidated on every `pithy dev`, for as long as the file write kept failing. Minting now happens in one exported place, the file is written, and only what landed is seeded.
  
  **`pithy add` seeds against the config it just wrote.** The run held the module it imported before rewriting `pithy.config.ts`, so the registry it seeded against was the composition from before the add and the secret it had just minted never reached the store. It re-imports past the cache. Under Bun the query busts the cache on a path specifier and not on a `file://` URL — the difference is why this looked fixed and was not.
  
  **A JSONC syntax error carries no cause.** `comment-json`'s `SyntaxError` quotes the source it choked on — the whole file, OAuth client secrets included — and it was attached as `cause`. The line and column are kept; nothing else is.
  
  **`Object.hasOwn`, not `in`.** Four lookups walked the prototype chain: a `currentVersion` of `toString` passed the loader and failed later inside the store, a stale name matching an `Object.prototype` key never reported as undeclared, and a secret so named was silently dropped from a write the caller was told had landed.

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

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - One way to give a test a secret, in `@pithy-sh/secrets/src/test-utils/secretFixtures`.
  
  Until [#153](https://github.com/pithy-sh/pithy/issues/153) there was nothing to share, because nothing was needed. Dev resolved every secret from a plaintext binding whatever its registry said, so a test put `{"auth-session-secret": "x"}` on the worker env and the reader took it. Four capability packages learned that trick independently, and 139 tests used it. It was never a fixture: it was a product code path, bent — and [#153](https://github.com/pithy-sh/pithy/issues/153) removed it. Anyone writing a capability against this kit hit the same wall on the same day.
  
  **`seedSecrets(env, registry, values)` is the Workers-runtime answer.** It writes the real encrypted row: the same value envelope, the same AES-256-GCM envelope, the same master-key resolution, the same schema validation at the read. The code under test reads through `secretsStore` exactly as a deployed worker does, which is the point of running in workerd at all. It creates the secrets tables on first use, so a suite needs no migration step of its own, and it upserts, so a case that wants different credentials than its suite's default just seeds over them.
  
  **`stubSecrets(registry, values)` is the Node-runtime answer,** and the split is decided by the runtime rather than by taste. There is no D1 in a Node project and `SystemSecretsStore` needs one, so the resolved accessor is built in memory and installed at `configureSharedSecrets`'s `resolve` seam — a seam that exists to be replaced. A name the fixture omits stays *unresolved* rather than becoming `undefined`, so "declared but never provisioned" is expressible and reads as `secrets/not_found`.
  
  Both take the capability's own registry, and both hold a value to it: a `json` fixture is checked against the entry's schema before it is stored or resolved, so a fixture production would reject fails at the line that wrote it, naming the secret and never echoing the value.
  
  `devEncryptionKeys()` mints the `SECRETS_ENCRYPTION_KEYS` binding a seeding suite needs. It is a module of its own with no runtime imports, because a `vitest.workers.config.ts` is loaded through Node's own resolver and cannot follow this repository's extensionless specifiers — import anything heavier and the config stops loading before a single test runs.
  
  **What a package adopting this has to add.** `d1Databases: ["SECRETS"]` and a `SECRETS_ENCRYPTION_KEYS` binding on its Miniflare config, and the two entries on its `Cloudflare.Env` declaration. That is the same cost [#153](https://github.com/pithy-sh/pithy/issues/153) states for a deployed Worker, arriving in the test suite for the same reason: a `d1` secret has one home now, and tests read it from there.
  
  `turnstile`'s middleware doc no longer says the widget secret resolves from `.dev.vars` in local dev. It resolves from the row, everywhere.
  
  Nothing about any capability's behavior changes here. Everything about how its tests say "this secret has this value" does.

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

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add` writes every option the capability requires.
  
  `pithy add` renders one `key: default` per manifest option, and a manifest could only state a JSON scalar. `SecretsConfig.registry` is neither optional nor a scalar, so no manifest could declare it and `pithy add secrets` wrote `secrets({ rotationIntervalDays: 30 })` — a registration missing a required property. `bun run typecheck` on a freshly scaffolded project then failed `TS2741` before the adopter had touched a file, and secrets is the first capability most projects add, because auth, email and payments all read their credentials through it.
  
  An option's manifest value may now be an empty object or an empty array, and `@pithy-sh/secrets` declares its `registry` as one. The contents stay the adopter's — `add` cannot invent a secret — but the key is present, the config compiles, and the comment above it says what belongs inside. `pithy upgrade` reports and writes the same option into a project that composed secrets before this. Neither `--set` nor the interactive prompt will touch such an option: both carry strings, and a registry is not a string.
  
  `scaffoldGates.test.ts` now runs `pithy init` → `pithy add secrets` → `tsc -b` against a real scaffold, which is the sequence that was never run end to end.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - A secret that cannot be resolved fails its own read, not everyone else's.
  
  `secretsStore` resolves the whole registry up front, and the shared accessor hands it the combined registry of every composed capability. So one declared-but-unset secret, anywhere, made the accessor unavailable to all of them: a route reading `auth-session-secret` failed with `secrets/not_found` on `auth-google-credentials` until all four OAuth pairs were seeded. None of them are needed unless that provider is enabled, and auth's registry says so in prose. Eager resolution turned every conditional secret into a boot requirement, and did it across a capability boundary neither capability's code mentions.
  
  A secret that fails to resolve now holds its error, and the read of that secret raises it. Nothing is swallowed — a genuinely missing secret still fails loudly, still names itself, still at the first read of it. It just stops taking its neighbors down. A store nobody can reach is held the same way, against each `d1` secret by name, so a `cf-secrets-store` secret beside it still reads.
  
  The named reads stay synchronous. Resolution is still eager and still one batch; only the failure moved.
  
  Fixes [#170](https://github.com/pithy-sh/pithy/issues/170).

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

- [#261](https://github.com/pithy-sh/pithy/pull/261) [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c) Thanks [@kingmesal](https://github.com/kingmesal)! - No statement binds more than D1 accepts.
  
  D1 takes 100 bound parameters. Five capabilities bound a variable number into one statement without asking, while the arithmetic to avoid it sat in `core`'s `boundParameters.ts`, unimported. The primitive was never missing. It was never called.
  
  - **email** — the scheduler's claim bound two fixed parameters plus a batch sized by `SCHEDULER_BATCH_SIZE`. The default of 50 was safe; 100 bound 102 and every cron tick failed. A typo in that variable was worse: `NaN` produced one empty batch, so nothing was claimed, nothing was sent, and nothing said so.
  - **secrets** — `getValues` read every D1-backed secret the registry declares in one statement. An app declaring 101 of them could read none, and since every capability's secrets resolve through that one call, that is a Worker that does not start.
  - **rating** — `getMany` bound one parameter per player. `players` has a minimum of two and no maximum, and the docs promise any count, so a 120-player game failed every `recordResult`.
  - **leaderboard** — the rank refresh declared its own copy of D1's cap and a chunk size hand-derived from it. `RefreshOptions.chunkSize` was unvalidated: `40` bound 120, and `0` reported a board complete having ranked nobody.
  - **leaderboard, again** — a segment is a caller-supplied list. The HTTP route refused an oversized one; `topEntries` and `rankOf` are exported, and a direct caller's 120-friend segment reached D1 with 124 parameters.
  
  All five now go through `boundParameters.ts`. The private chunker is gone, and so is the duplicated constant.
  
  Two operator-supplied numbers had no ceiling, and neither has one now — the statements size themselves, so `SCHEDULER_BATCH_SIZE` is purely a fan-out knob and `chunkSize` purely a pacing one. What each refuses is a value that is not a count at all, named at the boundary, because there is no safe number to clamp a typo to.
  
  **The rule moved to the thing being called.** `createDatabase` — the one seam every Kysely instance in the kit comes from — now refuses a statement over the cap at `D1PreparedStatement.bind`, where the count is what the driver hands the platform rather than what a caller intended. A query site cannot opt out, and one that has never heard of the limit is covered anyway. The failure names the rule instead of leaving `too many SQL variables` for somebody to trace back to a list.
  
  The gate states the invariant rather than a file list: no statement this repository executes binds more parameters than D1 accepts, at any width. A gate naming the four known producers would have gone green the moment a fifth appeared — and a fifth appeared within a week of the fourth being fixed.

- [`550252e`](https://github.com/pithy-sh/pithy/commit/550252e8304bc1f9a6bf94d440c50f8a6b974616) Thanks [@kingmesal](https://github.com/kingmesal)! - State what a projection may publish, instead of listing what it may not.
  
  Four surfaces that cross a trust boundary were guarded by lists of strings that must not appear in the response — a ciphertext, a snapshot marker, `payload`, `s3cret`, a handful of credential shapes. A negative list is complete only against the values somebody thought of, and a projection widens by gaining a *field*, which is the one event no value list can observe.
  
  `unpublishedIn` from `@pithy-sh/core/src/projection/published` is the invariant in its positive form: every leaf in the document must be a fact the surface publishes, and every key must be one written out by hand in the test. Both halves, because either alone lets the mistake through — `true`, `false` and `null` are in every JSON document's vocabulary, so only the key half can police a new boolean, and only the leaf half can catch a forbidden value arriving under a name nobody predicted. A value JSON cannot express is refused rather than skipped: a fallthrough returning "nothing to see" for a whole type is the defect this replaces.
  
  Applied to the secrets status read and rotation history, the payments client projection, and the two management row projections. The payments catalog read, which had the first version of this sweep inline, now calls the primitive rather than keeping a fifth copy of a walker whose first draft was blind to booleans and nulls.
  
  The permitted key set is a literal at every call site, never `Object.keys(Schema.shape)`. A gate that reads its own subject cannot fail when the subject changes.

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

- [`1cf67d1`](https://github.com/pithy-sh/pithy/commit/1cf67d1a8f6e94be70643d6e3c4779eb0913612c) Thanks [@kingmesal](https://github.com/kingmesal)! - A key is not a field, and four capabilities could not go red.
  
  **Degrading a record key merges it.** `needs` is keyed by issuer, and [#324](https://github.com/pithy-sh/pithy/issues/324) gave the key the field's rule — `SecretIssuer.catch("other")`. On a field that rewrite is a rename and costs nothing; on a key it is a silent merge. Keyed that way, `{ vercel: ["deployments:write"], netlify: ["sites:write"] }` parsed to `{ other: ["sites:write"] }`: vercel's requirement gone, the parse successful, nothing anywhere reporting it. Requirements lost without a word are worse than a manifest that refuses to parse, because a refusal is visible. The key now keeps the name it was written with, held to the shape of a name, and a client that only knows the closed set narrows it with `SecretIssuer.safeParse` where it renders — the same answer it used to be handed, with the scopes still beside it and a second unknown issuer still a second entry.
  
  **The gate that filtered itself green was replaced in three capabilities by no gate in four.** Payments, storage, media and turnstile had no manifest↔registry test at all, and `@pithy-sh/secrets` had one over the capability's registry and none over the manager Worker's — so its Cloudflare account token declared both axes correctly and reached no client. Five of thirteen kit secrets declared neither origin nor rotation. All thirteen declare both now: the payment rails' bundle is obtained from four consoles and replaced by a human, R2 access-key pairs are made at Cloudflare and remade there because no API mints one, media's Images and Stream token and turnstile's widget secret are obtained from Cloudflare and rolled by Cloudflare's own API. Each capability states the invariant — every registry entry appears in the manifest, and says where it comes from and how it is replaced — and each was watched failing: an entry declaring neither axis was planted in all five, and all five went red naming it.

- [`6ba91d8`](https://github.com/pithy-sh/pithy/commit/6ba91d8f967bd42460a81338a3629ce08b51b8a9) Thanks [@kingmesal](https://github.com/kingmesal)! - An at-rest key rotation records the instant the pass began, not the instant it resumed.
  
  `runAtRestKeyRotation` read its clock in the driver body. A Workflow does not resume inside the step it died in — it re-executes the body from the top and serves every completed step from the journal — so a rotation interrupted at midnight and resumed at six wrote `lastRotatedAt: 06:00` for a pass that started at 00:00. This is the key material every other secret is encrypted under, and a rotation history that misdates itself is one that cannot be reconciled against an audit.
  
  The clock is journalled in a `pass-instant` step now, as epoch milliseconds so the value survives a JSON round-trip through the journal unchanged. The `options.now` seam a test injects through is untouched: the read moved inside the step, so an injected clock is still what gets read and still what gets journalled.
  
  It was checked, not assumed, that this clock carries no liveness meaning. `lastRotatedAt` has one reader — `isRotationDue`, a cadence question asked in days by a cron that starts nothing while an instance is live — and the rotation row's own `startedAt`/`completedAt` are written inside `RotationTracker`'s steps and read only for display. Nothing re-drives this pass off a timestamp, so freezing the instant strands no running work. The sibling clock in the email worker looked equally plain and was not.

- [`d0e1744`](https://github.com/pithy-sh/pithy/commit/d0e1744f75cd0520252d36efb7309875fe678327) Thanks [@kingmesal](https://github.com/kingmesal)! - No Workflow driver body reads a clock or a random source outside a step, and a gate over every shipped Workflow says so.
  
  A Cloudflare Workflow does not resume inside the step it died in. It re-executes the driver from the top and serves every completed step from the journal, so anything the body computes answers differently on the second attempt. [#328](https://github.com/pithy-sh/pithy/issues/328) moved payments' run id into a step for exactly that reason and left `const now = deps.now()` on the line above it — the same defect, one field over, in the fix for it. `startedAt` was therefore recomputed on resume, and a run interrupted at nine and resumed at three recorded a start six hours **after** the repairs its own id is stamped on. The runs table exists to answer "when did this pass run and what did it fix", and its answer was a row that began after its own work.
  
  The id and the clock are minted together in one `start-run` step now (which replaces `mint-run-id`), as epoch milliseconds, because a journal round-trips JSON. Proved by driving a real interrupt-and-resume with a clock that moves six hours, and asserted over the work rather than over a constant: no row the run repaired was written before the run says it started.
  
  The sweep found three more, in three capabilities. `TestersDailyWorkflow` read `new Date()` in its body, and `now` decides the day key every snapshot is written under — a pass that began at 23:50 and resumed after midnight wrote the cohorts it had finished under yesterday and the rest under today, and the darkness histogram cannot be recomputed after the fact. `EmailSendWorkflow` read its clock a frame down, inside `buildSendDeps`, so a batch resumed the next day dated its remaining jobs and every link expiry with it. `runAtRestKeyRotation` read one for the key version it stamps. All three are journalled. Leaderboard's `RankRefreshWorkflow` already did this correctly and is what the others now look like.
  
  The gate is `packages/cli/src/ci/workflowDrivers.ts`, and it states where a value may be produced rather than listing the ways to produce one: **a driver body may not evaluate a nullary call or a nullary construction.** A call with no arguments cannot compute its answer from its input, so the answer came from outside the program — which closes over `Date.now()`, `new Date()`, `crypto.randomUUID()`, `performance.now()`, the injected `deps.now()` that no list of global names could have caught, and the sixth spelling nobody has written yet. A function-like node is a definition rather than an evaluation, so `now: () => new Date()` handed to a step stays legal and a `step.do` callback needs no special case; a call into the module's own functions is followed, which is how email's clock was found.
  
  The population is discovered, never declared: every class extending `WorkflowEntrypoint`, plus every function taking a step runner — itself recognized by shape, as any interface whose one member is `do(name, callback)`. Fourteen Workflows and four delegates, asserted exactly and cross-checked against the `className` every `WorkflowSpec` declares, which is a second enumeration maintained for an unrelated reason. Three of the fourteen do not live under `src/workflows/`, so a gate that had globbed that directory would have covered eleven and reported itself green — pithy-sh/pithy#326 finding 4, avoided by asserting the set rather than a floor. Each of the four defects was planted back into the real tree and named with its file, line, driver and expression; a fifteenth Workflow was planted and the population assertion failed on it.

- [`19312ab`](https://github.com/pithy-sh/pithy/commit/19312aba66567a06fa46ef3394711eadd3f8bd1e) Thanks [@kingmesal](https://github.com/kingmesal)! - Give Workflow steps a stated retry classification, and stop retrying answers that cannot change.
  
  A Workflow is chosen because of its retry semantics. A step that inherits the platform default has not decided — it has deferred, and the default is retry-everything. So `create` refusing a secret name that already exists, which is the write path working, was backed off and re-driven as though the name might stop existing. Measured against a real Workflow in `wrangler dev`: the duplicate write errored after **32.2 seconds**. It now errors after **0.9**, on the first attempt.
  
  `classifiedSteps` in `@pithy-sh/core/src/workflow/faults` is the seam. A capability states the error codes it retries and the reason a second attempt could answer differently; core answers for D1's vocabulary through the classifier `withD1Retry` already had, so a fault the inner layer refused to retry is terminal at the step too; everything else is terminal. Retry is opted into, never inherited. The conversion happens **inside** the step callback, because by the time a `step.do` promise rejects the retries have already been spent.
  
  Secrets and payments state theirs — `secrets/already_exists` and `secrets/not_found` are terminal, an unreachable Cloudflare API is not; an unreachable store fails a reconcile page so it re-drives, every other refusal about a purchase does not. Email's is stated and tested in `send/retryPolicy.ts` beside the `E_*` table it agrees with.
  
  `core/src/workflow/retryClassification.test.ts` is the gate: every Workflow entrypoint hands its step to the classifier and uses it nowhere else. It discovers the population from the tree, asserts it against two hand-written lists, and was planted against — a raw `step.do` and a newly added Workflow each fail it. The seven Workflows still on the platform default are listed there and tracked in [#348](https://github.com/pithy-sh/pithy/issues/348).

- [`a2a6e83`](https://github.com/pithy-sh/pithy/commit/a2a6e832b2fde486dc1dfd3fe1e47189d7b872c4) Thanks [@kingmesal](https://github.com/kingmesal)! - A successful rotation records a rotation, whichever path ran it.
  
  `pithy secrets rotate` dispatched an ordinary `update`, and an update is not an event the write core can name — so nothing advanced `lastRotatedAt`, the secret reported **overdue** permanently, and rotating again did not help because the next rotation was also an update. The same act performed from a control-plane client recorded correctly. Two paths to one act, disagreeing about whether the act happened, and an operator rotating on the command line during an incident told by the product that they did not.
  
  `rotateSecretValue` now takes a `RotationLedger` as a **required** argument and brackets the run with it: refuse, open the row, produce once, store with retries, close the row. Required because an optional one is the one a caller forgets, which is exactly how this happened. The row opens before the roll, so a rotator that never returns still leaves an `in_progress` trace; it opens only after every refusal, so a rotation that never started writes no history.
  
  Two implementations of one seam, because there are two kinds of caller and only one holds the database. `trackerRotationLedger` writes the table directly, for anything running inside an environment. `dispatchedRotationLedger` reaches the same table through the manager write-Workflow, which is how the CLI writes anything — two new dispatch modes, `rotation-open` and `rotation-close`, answered by `runWriteWorkflow`. Both compose the closing verdict the same way, per environment: a fan-out that reached staging and stranded prod closes `success` in one ledger and `failed` in the other.
  
  A first write and a rotation stay different events. `recordBaseline` keeps writing `trigger: baseline` on the create branch, a rotation writes `manual` with an actor, and `pithy secrets update` records neither — inferring a rotation from a write would let a typo fix advance a freshness clock nobody rotated.
  
  Bookkeeping never blocks the act: a ledger that cannot be reached costs the row, not the rotation. A close carries a reason **code**, never free text, so the failure sentence is composed inside the Worker and no shape crossing the wire could carry a value.

- [`52a7896`](https://github.com/pithy-sh/pithy/commit/52a7896a425163dd00c751fa9928d4b48e7b177f) Thanks [@kingmesal](https://github.com/kingmesal)! - A secret that will not decrypt costs its own name, and no other.
  
  `SystemSecretsStore.getValues` is the one call every `d1` secret in an application resolves through, at boot, in a single batch. It decrypted the rows in a bare loop. One row that would not open threw out of the whole read, and `secretsStore` held that throw against **every** `d1` name it had asked for — including the ones that opened cleanly.
  
  Neither cause is exotic. A corrupt ciphertext is a bad write or a bad restore. A `keyVersion` no longer in `SECRETS_ENCRYPTION_KEYS` is a master-key rotation that pruned a version some row still names, which is the one job this package runs on a cron.
  
  `[#170](https://github.com/pithy-sh/pithy/issues/170)` established that a failure belongs to its secret. That was true of a **missing** row and not of an **unreadable** one — a narrower guarantee than the sentence reads, and narrower in the direction nobody would guess from it. It is true of both now.
  
  It is also why `[#381](https://github.com/pithy-sh/pithy/issues/381)`'s own title case was only half covered. `[#381](https://github.com/pithy-sh/pithy/issues/381)` split the OAuth provider credentials off the sign-in precondition, so a provider that will not resolve no longer ends email/password and magic-link sign-in. An *unreadable* `auth-github-credentials` still did, one layer lower: `auth-session-secret` was in the same batch and died with it. Correct once the batch had failed, and the batch should not have failed.
  
  Each row now lands as a `StoredSecretValue` — `{ state: "readable", value }` or `{ state: "unreadable" }` — filed under its own name. **The state rides on the value**, so a caller cannot reach a plaintext without narrowing and forgetting the unreadable case is a compile error rather than a silent empty. **Absent is a third fact and stays outside the union**: a name with no row is simply not a key in the record. Missing and unreadable are different faults with different remedies — provision it, versus investigate the row or re-seal it — and the reads tell them apart, `secrets/not_found` against `secrets/crypto_failed`.
  
  **The guard's `catch` takes no binding.** A decryption failure's own text names the key version it tried and the context it tried under. None of it travels: there is no error object in scope to attach as a `cause` or fold into a `detail`, so it is impossible to reach rather than merely unused. The refusal is built fresh from the secret's name.
  
  `getValue` is unchanged for its callers and still answers `undefined` for a name with no row. A stored row that will not open throws, naming the secret — what it must not do is say "not provisioned" about a value that is sitting right there.

- [`0d14086`](https://github.com/pithy-sh/pithy/commit/0d140860f5907f04fc362f9f9e4debe2b21328e9) Thanks [@kingmesal](https://github.com/kingmesal)! - A rotation failure is recorded as a code, so no call site can write an exception's own text.
  
  `rotationLedger.ts` has always said `error_message` holds fixed text chosen by a code and never composed
  from an exception. `atRestKeyRotation.ts` composed one from `cause.message` anyway, on the master-key
  rotation path — where the exceptions come from decryption, envelope decoding and config parsing, which are
  the paths whose text can carry key material.
  
  `RotationTracker.markFailure` now takes a `RotationFailureCode` and renders the sentence itself. A caller
  holding an exception has nowhere to put it, which is a compile error rather than a comment asking. The
  throw is still raised unchanged, and its context still travels in a `PithyError`'s `detail`, which the
  HTTP codec strips.
  
  `reencryptBatch`'s per-row catch no longer binds, and `ReencryptResult` no longer carries an `errors`
  array. Nothing read it, which is why it was worth removing rather than keeping: a field waiting to be
  surfaced is how a disclosure arrives in one reasonable-looking commit.
  
  `admin/status.ts` still refuses to publish the column. That refusal is defense in depth and was never the
  invariant.

- [`97cd84a`](https://github.com/pithy-sh/pithy/commit/97cd84ad01b94e6392de31f48eee7fcd7d23d653) Thanks [@kingmesal](https://github.com/kingmesal)! - A malformed row in `admin/status` costs its own name, not the read.
  
  Three batch reads decoded rows in bare loops, so one row that would not decode threw out of the whole
  read. `[#387](https://github.com/pithy-sh/pithy/issues/387)` named two; the third — the `lastRotatedAt` decode in `rotationFacts` — was found by asking
  the issue's closing question.
  
  - `storedFacts` decoded `createdAt` and `updatedAt` per row inside the chunk loop.
  - `rotationFacts` decoded the `max(case when …)` aggregate the same way.
  - `readSecretRotations` ended `rows.map((row) => SecretRotationRecord.parse(row))`, so one bad row emptied
    a whole secret's history.
  
  Each row's outcome now rides on its value, so a caller cannot reach the facts without narrowing.
  `readSecretStatus` answers `SecretStatusEntry[]` and `readSecretRotations` answers
  `SecretRotationEntry[]`. Absent stays outside the union: a name with no row is still a readable status
  whose nulls say so, which keeps *missing* and *malformed* separate before either becomes an error.
  
  Every guard's `catch` takes no binding, so nothing derived from a decode failure can travel — these rows
  sit beside `error_message` and `metadata_snapshot`.
  
  `secretsHealth` reports a number when one row is bad rather than the capability reporting `unavailable`.
  `[#350](https://github.com/pithy-sh/pithy/issues/350)` made that blast radius survivable; it did not make the read correct, and the manifest could not say
  which row was the problem. `GET {base}/admin/status` gains an `unreadable` array of registry names, and
  `GET {base}/admin/status/:name/rotations` an `unreadable` count.
  
  `readSecretStatus`'s own `SecretStatus.parse` is deliberately left unguarded: it runs over registry
  declarations `defineSecretRegistry` already refused at define time, so a throw there is an author error,
  not a bad row.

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

- [`0986bda`](https://github.com/pithy-sh/pithy/commit/0986bdaac380f740c1fbc2953078f5e23137f356) Thanks [@kingmesal](https://github.com/kingmesal)! - Keep the server data layer out of a response schema.
  
  A response schema is a module a browser imports. That is the whole reason §HTTP makes an admin response a Zod object rather than an interface: the client of an admin route is a management client reading a customer's Worker across a trust boundary, and it has to validate what comes back. `[#418](https://github.com/pithy-sh/pithy/issues/418)` added one line to `packages/support/src/http/responses.ts` — `import { SUPPORT_BILLING_SCOPE } from "../link/sender"` — and brought the sender's whole import list with it: `@pithy-sh/auth`'s Kysely builder, `@pithy-sh/payments`' table map, D1. `pithy-sh/dashboard`'s client program stopped compiling on `Cannot find name 'D1Database'` in a file it had never heard of.
  
  **`SUPPORT_BILLING_SCOPE` now lives in `@pithy-sh/support/src/data/billingScope.ts`**, which imports nothing. The argument for declaring it once has not changed — the value the `WHERE` clause filters on and the value a console is told must be the same value — only where "once" is. `link/sender.ts` and `http/responses.ts` both import it and neither reaches the other.
  
  **`CarriesNoValue` now lives in `@pithy-sh/secrets/src/valueBearing.ts`**, for the same reason found by the same sweep. `http/responses.ts` imported it from `admin/status.ts`, a Kysely reader, and a type-only import is still an edge the compiler follows: the D1 layer was in the browser program's file set, one bare Workers global away from the error support actually shipped.
  
  **`@pithy-sh/auth/src/data/tables.ts` imports `D1Database` by name.** It named it off the global scope, which compiles only for a consumer that has already loaded `@cloudflare/workers-types` — and a browser program has not. This is what turned the import above from dead weight into a red build.
  
  **The rule is now stated and held: a module a browser may import reaches no module that needs the Workers runtime.** `tooling/browser-scopes` gains a fourth program, compiling every capability's response schemas under the DOM lib with `types: []`, and a test that derives its expectation from the tree — every `packages/*/src/http/responses.ts`, so a capability landing tomorrow is covered by the commit that adds it. Beside it, an answer to the half `tsc` cannot give: a reached module that spells its Workers types *correctly* compiles everywhere and is server code all the same. `@pithy-sh/secrets` was failing that half while compiling green.
  
  **That second half was a walk over the import graph, and three spellings walked past it in two rounds (Jim, 2026-08-21).** The walk found import specifiers with a regex over source text, and the argument for it read: *"the split is by what a program can refuse. `tsc` under `types: []` owns everything that fails in a browser's ambient environment; the walk owns everything a program cannot refuse, cannot read as a fault, or never got to look at."* **The split is still right. The walk was the wrong thing to put on its far side.** It missed `../link/sender.js`, which Bundler resolution follows to the `.ts` beside it. It missed `/// <reference types="@cloudflare/workers-types" />`, which the pattern never matched and which `tsc` honors whatever `types: []` says. It missed a comment inside a multi-line import list, because the pattern was `[^;]*?` and one semicolon anywhere in a statement stops it matching at all. Each of the three, planted, re-attached the whole [#419](https://github.com/pithy-sh/pithy/issues/419) chain with `tsc -p tsconfig.responses.json` at exit 0 and the suite green. It failed the other way too: pointed at every module in `packages/`, it threw on 53 of 1,912 — 30 of them on an `import` statement that lives inside a scaffold **template literal**, and 23 on `.json` imports that `resolveJsonModule` makes real compiler-followed edges.
  
  Three is not bad luck. It is the instrument. **A regex over source text is a second, hand-written model of TypeScript's grammar and of its module resolution, kept beside the real one, and the only thing it can ever be is behind.** So the walk is gone and the compiler answers: `tsc --listFiles` reports which files a program actually included, and every spelling above is one entry in that list — a named import, a subpath, a `.js` re-export three modules down, and a reference directive, whose *being honored* and *appearing in the list* are the same event. A directive inside a template literal appears nowhere, because the compiler does not read emitted text. There is no fourth spelling to find, because nothing is spelled: the question asked is not what the text looks like but what the compiler opened.
  
  The assertion is an allowlist of the packages a browser build may have — `zod`, and nothing else has ever been reached from those eight modules. A blocklist naming `@cloudflare/workers-types` would be the count-of-spellings mistake one level up, with `kysely-d1` and `wrangler` the next two entries somebody is behind on. One thing was given up: the walk printed a trail, and a file list prints none. What replaces it is one program per response module, so a failure names the capability, and `typecheck`'s own diagnostics name the file and the line for anything a browser's environment can refuse. [#419](https://github.com/pithy-sh/pithy/issues/419)'s report was `packages/auth/src/data/tables.ts(35,34): error TS2552`, with no trail, and that was enough.
  
  **And the gate never re-ran when its subject changed.** `@pithy-sh/browser-scopes`'s `test`, `test:node` and `typecheck` hashes were invariant to every file under `packages/` — its subject is every capability, its turbo inputs were its own package. Reproduced with the cache warm: with the [#419](https://github.com/pithy-sh/pithy/issues/419) chain planted back, `turbo run test --filter=@pithy-sh/browser-scopes` printed `Cached: 1 cached` and `16ms >>> FULL TURBO`, replaying a `20 passed` from before the planted file existed. Forced, the same tree fails. `turbo.jsonc` names `$TURBO_ROOT$/packages/**` now — the whole tree rather than the files the programs open, because the coverage assertion is a directory walk whose answer changes when a file *appears*, and a file nothing yet imports is a file no compile opens. `turboInputs.test.ts` stands over the declaration: the expected set is derived from `.github/scripts/crossPackageReads.ts` and from `git ls-files`, the declaration is asked of `turbo --dry=json` rather than parsed, and `turbo.jsonc` is itself in the key so the way to silence the guard is not to edit the file it guards.
  
  The same question, asked of this package's other two programs, answers `[#430](https://github.com/pithy-sh/pithy/issues/430)` with no machinery at all: `tsconfig.client.json` pulls in `@cloudflare/workers-types`, `hono`, `kysely` and `kysely-d1` today, because four `src/http/scopes.ts` modules and two `src/http/schemas.ts` modules reach the data layer through type-only edges. That is a change to `AdminRoute`'s shape in `@pithy-sh/core`, not a constant in the wrong module, and the gate says so where somebody would otherwise assume it covered them.
  
  **One thing this deliberately does not change: `@pithy-sh/auth`'s manifest.** `data/tables.ts` now imports `D1Database` by name, and `@cloudflare/workers-types` is a devDependency there. That is `[#431](https://github.com/pithy-sh/pithy/issues/431)`, and it is not auth's alone — fifteen packages name the types package in shipped source and `@pithy-sh/core` is the only one that declares it as a dependency. Promoting this one would leave the ledger less legible than it is now: one package correct because a branch happened to touch it, thirteen wrong, and no gate. Nor does this branch create the need. `tables.ts` named `D1Database` off the global scope before it, which requires the same package present and merely fails with a worse message; the named import narrows the failure rather than inventing the dependency. `[#431](https://github.com/pithy-sh/pithy/issues/431)` moves all fourteen behind one gate, which is the shape that holds.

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

- [`af1871b`](https://github.com/pithy-sh/pithy/commit/af1871b7e467d4e69e287038deaa0023e9c94ac3) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy token mint` creates scoped, least-privilege, account-owned Cloudflare API tokens for each job and stores them where you point it — no hand-crafting tokens in the dashboard. One `ci-system` credential covers your CI pipeline and grows as capabilities declare what they need; worker-consumer tokens (like the secrets manager's) land in the CF Secrets Store. Mint, list, rotate, and revoke, all non-interactive and `--json`.

- [#188](https://github.com/pithy-sh/pithy/pull/188) [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy secrets edit` opens the dev secrets file wherever it lives.
  
  Since the file moved to `<config>/<project>/secrets.jsonc` it is outside every checkout — nothing to gitignore, nothing a `git add -A` reaches, nothing an `npm pack` carries. It also stopped being something you could open, and "resolve the path yourself" is not a workflow. A symlink back into the project would have fixed that and undone the move: a link is exactly what `tar`, backup software, a Docker build context and `npm pack` follow.
  
  The command resolves the file, opens it, validates what comes back, and writes it atomically at `0600`.
  
  **The edit is never the thing that is lost.** Your editor opens on a draft beside the real file, so the real file is only ever replaced by text that has already parsed and validated. An edit that does not parse is reported and handed straight back to you *with your text in it* — re-opening the file would silently discard everything you typed, and what you were pasting may be the only copy of that value in existence. An edit that still will not validate, that your editor abandoned, or that lost a race with a `pithy add` in the next terminal is kept in a file the error names.
  
  **The editor is resolved in one place**: `$VISUAL`, then `$EDITOR`, then `notepad` on Windows and `nano` (else `vi`) elsewhere. A known GUI editor given no wait flag is refused by name with the flag to add — `EDITOR=code` returns the moment the window opens, so waiting on it validates a file nobody has touched yet. Without a terminal at all, the command refuses and prints the path instead of hanging on an editor CI will never close. A test fails the build if a second module ever resolves an editor for itself.
  
  Nothing it prints or throws carries a secret value — not the notice, not the `--json` payload, not a validation error, and not the `detail` behind it. There is a test that says so.
  
  A broken dev secrets file no longer tells you to run `pithy seed`. Every command reads that file and the seed is rarely the one that failed; the message names the file and says what is wrong with it, and leaves the command to whoever ran it.
- Updated dependencies [[`5367798`](https://github.com/pithy-sh/pithy/commit/5367798875f200a46ec7e7a51c223e39a8b83380), [`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64), [`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64), [`bd6b339`](https://github.com/pithy-sh/pithy/commit/bd6b339d155ee5ec0746f42f5fb0e39d21a8f33d), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`bd9899e`](https://github.com/pithy-sh/pithy/commit/bd9899edc6af695a1ac795e83ff4cb073fd2d929), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`84beb3b`](https://github.com/pithy-sh/pithy/commit/84beb3b050b9f3643cfee9a11578a780cabd08df), [`35aabdd`](https://github.com/pithy-sh/pithy/commit/35aabdd1f1153ac0ccedff35f224cf9ac596daa2), [`5e93279`](https://github.com/pithy-sh/pithy/commit/5e9327927c0f59e1d94387f2880ddba0043ec600), [`d597eb3`](https://github.com/pithy-sh/pithy/commit/d597eb3c6f07c8bb47f5c00c19f7402f8327a46d), [`e04870f`](https://github.com/pithy-sh/pithy/commit/e04870fab31169f0721e9625ef8609f66a0a9f5d), [`a75a932`](https://github.com/pithy-sh/pithy/commit/a75a932b642026ed146f24bf63914ce6f0d8943f), [`da4525b`](https://github.com/pithy-sh/pithy/commit/da4525b6097fb2f8eca3a06b4a0e02ad66634b3d), [`550252e`](https://github.com/pithy-sh/pithy/commit/550252e8304bc1f9a6bf94d440c50f8a6b974616), [`3a75222`](https://github.com/pithy-sh/pithy/commit/3a752227e5030eb8f01668e1540a057b26cad163), [`7eef492`](https://github.com/pithy-sh/pithy/commit/7eef492699697a1c964da9d54059caef54c51ff9), [`704f8fa`](https://github.com/pithy-sh/pithy/commit/704f8faf6e94aafe115df7d74ac34b1f868b211f), [`57c6df1`](https://github.com/pithy-sh/pithy/commit/57c6df11e5e553de8b034aba66db929dbd165c3e), [`0f912a2`](https://github.com/pithy-sh/pithy/commit/0f912a2677ea731d16659cf6d3f5e98b11d3c53f), [`16115c4`](https://github.com/pithy-sh/pithy/commit/16115c463287cd9222aaa05f9658020e43ec41b7), [`2d014a2`](https://github.com/pithy-sh/pithy/commit/2d014a29940281261a79deaba2d24a61339e3d80), [`1cf67d1`](https://github.com/pithy-sh/pithy/commit/1cf67d1a8f6e94be70643d6e3c4779eb0913612c), [`3ad79d5`](https://github.com/pithy-sh/pithy/commit/3ad79d588d0dbac87003bdbf452443775529d7a3), [`df8362f`](https://github.com/pithy-sh/pithy/commit/df8362f77007dbd9b3248785eaab0231967426ea), [`fa29441`](https://github.com/pithy-sh/pithy/commit/fa294411c8169e47f639c92e915fb248110bac08), [`19312ab`](https://github.com/pithy-sh/pithy/commit/19312aba66567a06fa46ef3394711eadd3f8bd1e), [`ffb4dfe`](https://github.com/pithy-sh/pithy/commit/ffb4dfe135a3b3bb306d9ba7a14aaa7103db14e2), [`de57027`](https://github.com/pithy-sh/pithy/commit/de57027baf1d17e3554ba7da0821224fc2457bb1), [`84e3325`](https://github.com/pithy-sh/pithy/commit/84e332579c3ce5ac2c8e0d4f5e7134a4d8105413), [`cf37943`](https://github.com/pithy-sh/pithy/commit/cf37943eb1a7853462f23a55c2dc12fe9a7d5c8f), [`513483b`](https://github.com/pithy-sh/pithy/commit/513483b8476fd6c32ea5e880211b869a2bb8a7cb), [`3bca514`](https://github.com/pithy-sh/pithy/commit/3bca514e9bfbe1bab8ddc62a8da622af252780ea), [`5f1dd10`](https://github.com/pithy-sh/pithy/commit/5f1dd10965494118a94ef5f0f11c1fd8726b9674), [`fc7f19f`](https://github.com/pithy-sh/pithy/commit/fc7f19f6a4248eef00c98d6e907a14846a99a169), [`6e3c977`](https://github.com/pithy-sh/pithy/commit/6e3c977fe0aa7d0644aeac8a07c4032b5432d764), [`fe6081a`](https://github.com/pithy-sh/pithy/commit/fe6081a7d517789e81b7772ed2dea7a56a2fb745), [`bc3c8ec`](https://github.com/pithy-sh/pithy/commit/bc3c8ec8efb26028878aaf5bac1d276ff159149e), [`cd5c150`](https://github.com/pithy-sh/pithy/commit/cd5c1504739fbf39513cd5b0dc469093007df903), [`5ff5dd1`](https://github.com/pithy-sh/pithy/commit/5ff5dd1ad98c9ab469436c7fa2425e38c0662a18), [`b1bf0fb`](https://github.com/pithy-sh/pithy/commit/b1bf0fbee38e1f2e3854b529502e8046f7327f49), [`a81d012`](https://github.com/pithy-sh/pithy/commit/a81d0123dd13dfb41736927bc47801a6e475a095), [`bc1ddf1`](https://github.com/pithy-sh/pithy/commit/bc1ddf137d253790dc74633b09cb505fb1865bd6), [`47e40ff`](https://github.com/pithy-sh/pithy/commit/47e40ff274e03100da64b87f5af190bf3025f2e4), [`52b27f7`](https://github.com/pithy-sh/pithy/commit/52b27f7f67b5741ead702323d57754f2c07a4aad), [`36a66e7`](https://github.com/pithy-sh/pithy/commit/36a66e70630552c86722c71e62783a42cc094f27), [`36a66e7`](https://github.com/pithy-sh/pithy/commit/36a66e70630552c86722c71e62783a42cc094f27), [`2ea39d9`](https://github.com/pithy-sh/pithy/commit/2ea39d946f458d78a25fa54f47584cd98a982dfc), [`2ea39d9`](https://github.com/pithy-sh/pithy/commit/2ea39d946f458d78a25fa54f47584cd98a982dfc), [`0133b53`](https://github.com/pithy-sh/pithy/commit/0133b53ccec0eb03664bb3ff289a19f4c716d33c), [`8c90e2c`](https://github.com/pithy-sh/pithy/commit/8c90e2c5b22b5a16e8372450af0d8068cfdacd29), [`4ef5951`](https://github.com/pithy-sh/pithy/commit/4ef595178dddfc38e128f16c560cb9aa7769f1ae), [`05fb8b4`](https://github.com/pithy-sh/pithy/commit/05fb8b4c83d0cd2aa923709cc0dac00010b1971d), [`55af6d2`](https://github.com/pithy-sh/pithy/commit/55af6d2e421b8f476901e914124648e0c0ba0334), [`802513a`](https://github.com/pithy-sh/pithy/commit/802513a473828eee404b08d328a912b6b1faa8a4), [`31a7620`](https://github.com/pithy-sh/pithy/commit/31a7620a6bc5a05d43a4ec00cb4395af28fff0a5), [`2337456`](https://github.com/pithy-sh/pithy/commit/2337456baed2faba0372d19d88489eb4ad80254b), [`31dd6e9`](https://github.com/pithy-sh/pithy/commit/31dd6e935b157a5dac4d23eec9ca2f5b60b4f3b3), [`1071ace`](https://github.com/pithy-sh/pithy/commit/1071aceaad8a9d9e4acc9ac8b14c239cdc6ffe31), [`c9f2016`](https://github.com/pithy-sh/pithy/commit/c9f2016f3472213f9360bce740cac969f1efb632), [`a9d0368`](https://github.com/pithy-sh/pithy/commit/a9d0368637888d18a136251e41e97de3dd08347b), [`067355c`](https://github.com/pithy-sh/pithy/commit/067355c9eb378744ea2f98a368a5f46a07e74fca), [`818a596`](https://github.com/pithy-sh/pithy/commit/818a59624d1b2fa4370cd713abb66f3bdbbc746f), [`829ead9`](https://github.com/pithy-sh/pithy/commit/829ead903f8b41574f3581d659761e88a2d56d9a), [`b9219d8`](https://github.com/pithy-sh/pithy/commit/b9219d83ab90b7bc69ede9b590f2cc7ee5855d35), [`2bfb410`](https://github.com/pithy-sh/pithy/commit/2bfb41068b43979e5ff127b20bb5193b7a724410), [`8659595`](https://github.com/pithy-sh/pithy/commit/86595955a0f190d7c8efa534c0bfed23e532b21c), [`aaaeeff`](https://github.com/pithy-sh/pithy/commit/aaaeeffce8e921e2dbf71e946768cffd1da6cace), [`bb65b40`](https://github.com/pithy-sh/pithy/commit/bb65b409a2c1fcdf262de7d39c00314ff135979c), [`dd224b1`](https://github.com/pithy-sh/pithy/commit/dd224b1aeffcb0bc9b0c105015acc5b460817d94), [`3c8ffb3`](https://github.com/pithy-sh/pithy/commit/3c8ffb30480595354e83447c8dda2e2e9611f4a1), [`0ee382b`](https://github.com/pithy-sh/pithy/commit/0ee382b9c6eafbbe42f79fd9ac225ed11bbfb03f), [`fcb9502`](https://github.com/pithy-sh/pithy/commit/fcb950247371ca44c978b600d5bc1bdbd72b93b9), [`1f6afb8`](https://github.com/pithy-sh/pithy/commit/1f6afb89661b03639018c6854616d8a26931d24b), [`c645d19`](https://github.com/pithy-sh/pithy/commit/c645d190022da1bde420d1f03c30bbd98f007234), [`c58405e`](https://github.com/pithy-sh/pithy/commit/c58405ef35bf57cbd0ddf70c5f8651bba90d6b4f), [`0ce4cea`](https://github.com/pithy-sh/pithy/commit/0ce4cea8e8995dc5fe38601fda130a65e84b95b0), [`67d2cc4`](https://github.com/pithy-sh/pithy/commit/67d2cc4633f0fd66e328092e2aabce1dead48713), [`5668f08`](https://github.com/pithy-sh/pithy/commit/5668f0874a8df0fa9ad8477f3e1b48b46c181054), [`a4ab423`](https://github.com/pithy-sh/pithy/commit/a4ab423f07fd8d77061930c602444d5e9562d208), [`6f31178`](https://github.com/pithy-sh/pithy/commit/6f311786f8e2784d4fae7d95c9070e16e37e48c5), [`288848e`](https://github.com/pithy-sh/pithy/commit/288848e849f2aadf1f9444b3db03d94b781a0e1b), [`d74ce14`](https://github.com/pithy-sh/pithy/commit/d74ce140f5c19848eb7415d6b6ee86815107f83c), [`14ea4eb`](https://github.com/pithy-sh/pithy/commit/14ea4ebc48d29c0ee4bce102998afdadba39458f), [`af1871b`](https://github.com/pithy-sh/pithy/commit/af1871b7e467d4e69e287038deaa0023e9c94ac3), [`e92a9a0`](https://github.com/pithy-sh/pithy/commit/e92a9a0d3658745909e36d7d4c42a53716351653), [`535755a`](https://github.com/pithy-sh/pithy/commit/535755a799a16e290b745eb18cf50aba6113bbbe), [`a9fe34f`](https://github.com/pithy-sh/pithy/commit/a9fe34f7d3a1ec4bb881de3604b0f37d7ebcf982), [`f238b0a`](https://github.com/pithy-sh/pithy/commit/f238b0a63d16608bf203ffc763f800f29d535a80), [`b22db91`](https://github.com/pithy-sh/pithy/commit/b22db91d2dcd39b4c95bd53f082c98e5df952fff), [`0ad7c74`](https://github.com/pithy-sh/pithy/commit/0ad7c744a8898824e1dc9de075afec7dd81f079a), [`4b57172`](https://github.com/pithy-sh/pithy/commit/4b57172c27bf872d751f1bbe48eff412aedb9c02), [`2811006`](https://github.com/pithy-sh/pithy/commit/2811006b836a63d56002e0858ec6db697698807e), [`d42946d`](https://github.com/pithy-sh/pithy/commit/d42946d4ad2c6b78240fb99f29fb85dc5ff30ae2), [`309a384`](https://github.com/pithy-sh/pithy/commit/309a38476c57f4d33e01f67cc08f06436bf292e2), [`5dc508a`](https://github.com/pithy-sh/pithy/commit/5dc508a20d19c6e03beca35b799df8df9e772252), [`241ce03`](https://github.com/pithy-sh/pithy/commit/241ce0371d16cd9883ac7fdb7badc04247ca3a04), [`fdba68c`](https://github.com/pithy-sh/pithy/commit/fdba68c1daffe094d566b0f37ba305ca2f715f85), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`e5b8a60`](https://github.com/pithy-sh/pithy/commit/e5b8a6072612d8e0a331833c0bc6e2b7c86b9ce4), [`16163db`](https://github.com/pithy-sh/pithy/commit/16163dbc7ef1e4a2f01410edc94253f406fcd503), [`14ea4eb`](https://github.com/pithy-sh/pithy/commit/14ea4ebc48d29c0ee4bce102998afdadba39458f), [`5d69fb5`](https://github.com/pithy-sh/pithy/commit/5d69fb57c06d6a8d28a2bce43ccc3cf6e0c04097), [`d60788a`](https://github.com/pithy-sh/pithy/commit/d60788ac98e4317368156bdac438cebd621788a2), [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6), [`16163db`](https://github.com/pithy-sh/pithy/commit/16163dbc7ef1e4a2f01410edc94253f406fcd503), [`1e8c8c7`](https://github.com/pithy-sh/pithy/commit/1e8c8c7f80ca5f3b96ad48c859c90ac264c6c3f3), [`0ff0cd5`](https://github.com/pithy-sh/pithy/commit/0ff0cd54cb926a015b3bac7383976a36729788d4), [`532e438`](https://github.com/pithy-sh/pithy/commit/532e4381fe863d723734cb16841411d5d7541c52), [`128f0d3`](https://github.com/pithy-sh/pithy/commit/128f0d32907cbcc3856c38dc4b2d590e1423b156), [`96e5f51`](https://github.com/pithy-sh/pithy/commit/96e5f5120fd496665bb1019d8465183ae9e02e5a), [`24ae9cd`](https://github.com/pithy-sh/pithy/commit/24ae9cd339894399b424506902bcf7076ff6530b), [`9b5f242`](https://github.com/pithy-sh/pithy/commit/9b5f242a1e522feb1f7c04d7357bcdbc590bce9d), [`b84ec9e`](https://github.com/pithy-sh/pithy/commit/b84ec9ec2b785d4756067f6fdc8c4780bf978e1e), [`0bb29e2`](https://github.com/pithy-sh/pithy/commit/0bb29e26617e3003ea1229415b623e0bb658f205), [`20c4f6c`](https://github.com/pithy-sh/pithy/commit/20c4f6c55b628318a700840ca9584b433eeaca3d), [`3c011eb`](https://github.com/pithy-sh/pithy/commit/3c011eba0febe0f9c2a179388e48905beae17e1e), [`6f31178`](https://github.com/pithy-sh/pithy/commit/6f311786f8e2784d4fae7d95c9070e16e37e48c5), [`324d771`](https://github.com/pithy-sh/pithy/commit/324d771a67866cf6ecc9aee82c36fd5d31512a60), [`3a65e71`](https://github.com/pithy-sh/pithy/commit/3a65e71641d23d34a73d0b73128c7c02f0e65410)]:
  - @pithy-sh/cloudflare@0.1.0
  - @pithy-sh/core@0.1.0
