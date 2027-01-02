# @pithy-sh/payments

## 0.10.2

### Patch Changes

- Updated dependencies [[`86230c2`](https://github.com/pithy-sh/pithy/commit/86230c27294dc312849fd45935327ffb97e186db), [`f9f6d68`](https://github.com/pithy-sh/pithy/commit/f9f6d6834948e161af952ff34fbda2dfa4ad2caf)]:
  - @pithy-sh/core@0.30.0
  - @pithy-sh/ledger@0.7.2
  - @pithy-sh/secrets@0.7.2

## 0.10.1

### Patch Changes

- Updated dependencies [[`35a2f5d`](https://github.com/pithy-sh/pithy/commit/35a2f5dabe6a1280ac6a17577155bafe6983fc87), [`58b2a2e`](https://github.com/pithy-sh/pithy/commit/58b2a2e8d4fa0cf0211fcd5fff9f67e67e637463), [`6129ec7`](https://github.com/pithy-sh/pithy/commit/6129ec7ab4bb4d3c85eda1e0b8c7fdc7f1205664), [`57c5d31`](https://github.com/pithy-sh/pithy/commit/57c5d3164f9b64ae67968ee67ceed2f1cdfbcd5b), [`2ab1d46`](https://github.com/pithy-sh/pithy/commit/2ab1d46c415c5ef10c2b0406424de5dc56b38fe1)]:
  - @pithy-sh/core@0.29.0
  - @pithy-sh/ledger@0.7.1
  - @pithy-sh/secrets@0.7.1

## 0.10.0

### Minor Changes

- [#1074](https://github.com/pithy-sh/pithy/pull/1074) [`615f790`](https://github.com/pithy-sh/pithy/commit/615f7904d08e30e0b4c11d195ac81191d14254b9) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker loads each capability's routes, schemas and messages on the first request that needs them, not at startup, so it starts in a fraction of the CPU and stays well inside Cloudflare's startup limit. A capability built outside the kit hands core a loader for its routes; see the capability guide.

### Patch Changes

- Updated dependencies [[`615f790`](https://github.com/pithy-sh/pithy/commit/615f7904d08e30e0b4c11d195ac81191d14254b9), [`0520147`](https://github.com/pithy-sh/pithy/commit/05201479b4e0201f8b68d6333e41e0a96d526d5b)]:
  - @pithy-sh/core@0.28.0
  - @pithy-sh/secrets@0.7.0
  - @pithy-sh/ledger@0.7.0

## 0.9.2

### Patch Changes

- Updated dependencies [[`eb4e770`](https://github.com/pithy-sh/pithy/commit/eb4e770abd44b560388981e025e773b840597e7b), [`74567f8`](https://github.com/pithy-sh/pithy/commit/74567f80ddd562412af53ec1910deb9200f06235), [`29cccdf`](https://github.com/pithy-sh/pithy/commit/29cccdfa2f85a55d6216616c548069e1fb5bf708), [`d6293f6`](https://github.com/pithy-sh/pithy/commit/d6293f63802dc0414abcde48bff62bc36f41bc7c)]:
  - @pithy-sh/core@0.27.0
  - @pithy-sh/ledger@0.6.13
  - @pithy-sh/secrets@0.6.15

## 0.9.1

### Patch Changes

- Updated dependencies [[`334ffe3`](https://github.com/pithy-sh/pithy/commit/334ffe39d4f28c12d6c80b40327df60f46011e50)]:
  - @pithy-sh/core@0.26.0
  - @pithy-sh/ledger@0.6.12
  - @pithy-sh/secrets@0.6.14

## 0.9.0

### Minor Changes

- [#1046](https://github.com/pithy-sh/pithy/pull/1046) [`0d3be61`](https://github.com/pithy-sh/pithy/commit/0d3be612809df0f37e3f40428a9aa89e2326fa73) Thanks [@kingmesal](https://github.com/kingmesal)! - A purge's retain basis can name a catalog key, so the export tells each person why their rows were kept in their own language. The kit's own bases ship in English and Spanish.

### Patch Changes

- Updated dependencies [[`928aeb1`](https://github.com/pithy-sh/pithy/commit/928aeb17d5eafba2751b902bdc6abad416cfe56e), [`0d3be61`](https://github.com/pithy-sh/pithy/commit/0d3be612809df0f37e3f40428a9aa89e2326fa73)]:
  - @pithy-sh/core@0.25.0
  - @pithy-sh/ledger@0.6.11
  - @pithy-sh/secrets@0.6.13

## 0.8.7

### Patch Changes

- Updated dependencies [[`5e09159`](https://github.com/pithy-sh/pithy/commit/5e09159dd34e845573a4f555afdb4f5f01443c86)]:
  - @pithy-sh/core@0.24.0
  - @pithy-sh/ledger@0.6.10
  - @pithy-sh/secrets@0.6.12

## 0.8.6

### Patch Changes

- Updated dependencies [[`6889209`](https://github.com/pithy-sh/pithy/commit/6889209c48ef9df9e1511432fe1b070d98f57af7), [`197657e`](https://github.com/pithy-sh/pithy/commit/197657e0bf1f60f656291c6f03e70991bcc90838)]:
  - @pithy-sh/core@0.23.0
  - @pithy-sh/ledger@0.6.9
  - @pithy-sh/secrets@0.6.11

## 0.8.5

### Patch Changes

- Updated dependencies [[`f981136`](https://github.com/pithy-sh/pithy/commit/f98113667b52e62adb3c87fb9afc0da20dc00719), [`684b598`](https://github.com/pithy-sh/pithy/commit/684b5988cf7f067907ca917b0aa3a160201b19cd), [`358f6c4`](https://github.com/pithy-sh/pithy/commit/358f6c425d916a3976a6dd909f930d2bbd17ec88)]:
  - @pithy-sh/core@0.22.0
  - @pithy-sh/ledger@0.6.8
  - @pithy-sh/secrets@0.6.10

## 0.8.4

### Patch Changes

- [#990](https://github.com/pithy-sh/pithy/pull/990) [`dfb0986`](https://github.com/pithy-sh/pithy/commit/dfb09868bc6650779ed618f6a0837e92134de907) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add` writes the test bindings a capability needs, so the first Workers test after `pithy add secrets` passes.
- Updated dependencies [[`dfb0986`](https://github.com/pithy-sh/pithy/commit/dfb09868bc6650779ed618f6a0837e92134de907), [`5504976`](https://github.com/pithy-sh/pithy/commit/5504976482aeaea000fa212524f0353a27310da1), [`95d7e43`](https://github.com/pithy-sh/pithy/commit/95d7e43fc18408e915e57d3f7512b0d7af56abe4)]:
  - @pithy-sh/core@0.21.0
  - @pithy-sh/secrets@0.6.9
  - @pithy-sh/ledger@0.6.7

## 0.8.3

### Patch Changes

- [#971](https://github.com/pithy-sh/pithy/pull/971) [`9890353`](https://github.com/pithy-sh/pithy/commit/98903531e255a9a5050d8a74983f9c6fd07c2791) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker that owns its database gets its own capability hosts, so its email sends and its audit chain is checkpointed.
  
  Security: A Worker that owned its database never had its audit chain checkpointed, so a change to its audit rows went undetected.
- Updated dependencies [[`9890353`](https://github.com/pithy-sh/pithy/commit/98903531e255a9a5050d8a74983f9c6fd07c2791), [`8193d4f`](https://github.com/pithy-sh/pithy/commit/8193d4f7a5ef0d5294f7b639f0d289dcd35dc050)]:
  - @pithy-sh/core@0.20.0
  - @pithy-sh/secrets@0.6.8
  - @pithy-sh/ledger@0.6.6

## 0.8.2

### Patch Changes

- Updated dependencies [[`bc72a45`](https://github.com/pithy-sh/pithy/commit/bc72a45f5ea7119daa21b8d27aa15fbc454d23a3), [`f48bc27`](https://github.com/pithy-sh/pithy/commit/f48bc27b3c00462a0dbd0b071fbe088e5ff38381)]:
  - @pithy-sh/core@0.19.0
  - @pithy-sh/ledger@0.6.5
  - @pithy-sh/secrets@0.6.7

## 0.8.1

### Patch Changes

- Updated dependencies [[`ba1da3c`](https://github.com/pithy-sh/pithy/commit/ba1da3c323707f52d04831399685167df4be61ab), [`c286341`](https://github.com/pithy-sh/pithy/commit/c28634177e572427971b44afde974c5ebdb27ac1), [`7225148`](https://github.com/pithy-sh/pithy/commit/72251485c7be6669f3eabd96882d9ad75ebc17e3)]:
  - @pithy-sh/core@0.18.0
  - @pithy-sh/ledger@0.6.4
  - @pithy-sh/secrets@0.6.6

## 0.8.0

### Minor Changes

- [#931](https://github.com/pithy-sh/pithy/pull/931) [`5903449`](https://github.com/pithy-sh/pithy/commit/59034492338eabacb174ba022f30387ccbf342ee) Thanks [@kingmesal](https://github.com/kingmesal)! - Admin lists filter by state, type, template, category, action prefix and more on the server.

### Patch Changes

- Updated dependencies [[`d76c6c7`](https://github.com/pithy-sh/pithy/commit/d76c6c707813f114ffd6b51b7283401cfcfd3d85), [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7), [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7), [`46fa66b`](https://github.com/pithy-sh/pithy/commit/46fa66bebccd5992912f37a55e24b61e6b88923a)]:
  - @pithy-sh/core@0.17.0
  - @pithy-sh/ledger@0.6.3
  - @pithy-sh/secrets@0.6.5

## 0.7.2

### Patch Changes

- Updated dependencies [[`6a5d5ef`](https://github.com/pithy-sh/pithy/commit/6a5d5ef729b693894e8cc09e298439364bb15cd9)]:
  - @pithy-sh/core@0.16.0
  - @pithy-sh/ledger@0.6.2
  - @pithy-sh/secrets@0.6.4

## 0.7.1

### Patch Changes

- Updated dependencies [[`95122de`](https://github.com/pithy-sh/pithy/commit/95122dee96200ae3c01dffa2d6959be63efe01a1)]:
  - @pithy-sh/core@0.15.0
  - @pithy-sh/ledger@0.6.1
  - @pithy-sh/secrets@0.6.3

## 0.7.0

### Minor Changes

- [#869](https://github.com/pithy-sh/pithy/pull/869) [`a7dfe1c`](https://github.com/pithy-sh/pithy/commit/a7dfe1c18f4cec94ab3ee09be752f822b49ee047) Thanks [@kingmesal](https://github.com/kingmesal)! - Kit screens load data through `useRead` and run calls through `useAction` from `@pithy-sh/ui-core`, which `@pithy-sh/ui-react` re-exports for screens scaffolded before it, and a lint rule keeps raw `useEffect` out of kit code.

- [#834](https://github.com/pithy-sh/pithy/pull/834) [`f1783d0`](https://github.com/pithy-sh/pithy/commit/f1783d09311b5772e8d2853aac61beed86a8e74e) Thanks [@kingmesal](https://github.com/kingmesal)! - A management client can see every payment notification a store sent, whether it became a purchase, is still retrying, or was given up on, and what it changed.

- [#843](https://github.com/pithy-sh/pithy/pull/843) [`13f8764`](https://github.com/pithy-sh/pithy/commit/13f876492403babf162d46207503832d4f61fb59) Thanks [@kingmesal](https://github.com/kingmesal)! - Every capability that holds rows about a person now erases them on a purge and answers for them in an export, or says it keeps them and why.

- [#864](https://github.com/pithy-sh/pithy/pull/864) [`6521c97`](https://github.com/pithy-sh/pithy/commit/6521c97975d328dd2fd023e0a378e934348ea4ce) Thanks [@kingmesal](https://github.com/kingmesal)! - Your record of processing activities, the GDPR Article 30 document, now comes from your Worker: every purpose, the data it uses, its legal basis, who receives it, and how long it's kept.

- [#879](https://github.com/pithy-sh/pithy/pull/879) [`3bf6b34`](https://github.com/pithy-sh/pithy/commit/3bf6b3483ee1f6cbf1b8e9cd96f57a557b336ca1) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy ui add react-native` gives an Expo app the kit's screens, session and checkout on iOS, Android and the web, from one codebase.

### Patch Changes

- [#855](https://github.com/pithy-sh/pithy/pull/855) [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy` now ships an MCP server, so an agent can administer your Pithy application through the same scoped, audited control-plane seam the dashboard uses, with its tools discovered from what your Worker composes, on your machine with its own key or in CI with no key at all.

- [#855](https://github.com/pithy-sh/pithy/pull/855) [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45) Thanks [@kingmesal](https://github.com/kingmesal)! - Every control-plane scope now says what kind of operation it is, so a management client can cap what an agent is granted, and a management client or `pithy dashboard connections --principal` can find and revoke everything one person authorized.
- Updated dependencies [[`a0330f0`](https://github.com/pithy-sh/pithy/commit/a0330f072bba28704301326f0b605e76a2fe6278), [`aa818f4`](https://github.com/pithy-sh/pithy/commit/aa818f4aac8ef6df09a074ff14b7dfc839606694), [`0eb6eab`](https://github.com/pithy-sh/pithy/commit/0eb6eab0df433d420cd95e0d27f0be4a6ec7c582), [`24b1744`](https://github.com/pithy-sh/pithy/commit/24b17441d5dc9e75e123bf2da631aa8e657f1e0e), [`b0bccd8`](https://github.com/pithy-sh/pithy/commit/b0bccd8fbfae8cc5750013341bc102f99afc57fa), [`7a1664c`](https://github.com/pithy-sh/pithy/commit/7a1664c445e6f84fc5ab55c1b30c8ec2e73fe426), [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45), [`204b5d5`](https://github.com/pithy-sh/pithy/commit/204b5d5a8f7a901a65a83eaecc6303196709fcdc), [`f04d818`](https://github.com/pithy-sh/pithy/commit/f04d818b2e498ddfc1b44eac707c51e7044634fb), [`da603f4`](https://github.com/pithy-sh/pithy/commit/da603f47a0a96c4c7b8eaba2528c95021e6f9cef), [`df62262`](https://github.com/pithy-sh/pithy/commit/df622624dac2ad6b004b9e0d429ff1e701db3902), [`feb73e7`](https://github.com/pithy-sh/pithy/commit/feb73e7a55abe40485a689b5904430821e56f0c3), [`26bf2fe`](https://github.com/pithy-sh/pithy/commit/26bf2fed4e26b6c76d60f6c506c41e64ecbf6e0b), [`3a456ed`](https://github.com/pithy-sh/pithy/commit/3a456ed706627141ccfe270da09bcea0299e724d), [`2ca1808`](https://github.com/pithy-sh/pithy/commit/2ca18087e6ceba9cd4cc922df79559f4643f139e), [`97f7306`](https://github.com/pithy-sh/pithy/commit/97f73068fe9db8f2507590ac7c4fe7ef6b9dd16d), [`a51af92`](https://github.com/pithy-sh/pithy/commit/a51af92658b7dd8e3d2c6ef503d1647118240c78), [`13f8764`](https://github.com/pithy-sh/pithy/commit/13f876492403babf162d46207503832d4f61fb59), [`8c0081b`](https://github.com/pithy-sh/pithy/commit/8c0081be974673196052fadc7de1b455bb1bb523), [`6521c97`](https://github.com/pithy-sh/pithy/commit/6521c97975d328dd2fd023e0a378e934348ea4ce), [`3bf6b34`](https://github.com/pithy-sh/pithy/commit/3bf6b3483ee1f6cbf1b8e9cd96f57a557b336ca1), [`10eb7b1`](https://github.com/pithy-sh/pithy/commit/10eb7b1d5e1c61efbce076a31abd3f77021d59a7), [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45), [`1fcd6fb`](https://github.com/pithy-sh/pithy/commit/1fcd6fbae42500854f325c230ae5ea5c71813728)]:
  - @pithy-sh/core@0.14.0
  - @pithy-sh/ledger@0.6.0
  - @pithy-sh/secrets@0.6.2
  - @pithy-sh/ui-core@0.1.0

## 0.6.1

### Patch Changes

- Updated dependencies [[`b9d0453`](https://github.com/pithy-sh/pithy/commit/b9d0453e25c61d80eece0d8a08ac9d25c8bbadea), [`4ea8960`](https://github.com/pithy-sh/pithy/commit/4ea8960e54418748aea3ac5864ec61c7573ce4a3), [`afe98cc`](https://github.com/pithy-sh/pithy/commit/afe98cc0686356fe7b5267cbc39ca452df0242b6), [`b576f58`](https://github.com/pithy-sh/pithy/commit/b576f58fcda3962faeae75ec04ec37f8c1947f41)]:
  - @pithy-sh/core@0.13.0
  - @pithy-sh/ledger@0.5.1
  - @pithy-sh/secrets@0.6.1

## 0.6.0

### Minor Changes

- [#803](https://github.com/pithy-sh/pithy/pull/803) [`fc57559`](https://github.com/pithy-sh/pithy/commit/fc5755924da66f7b01c818084d21ff91ae10602c) Thanks [@kingmesal](https://github.com/kingmesal)! - Mark a field `pii`, `phi`, `secret`, or `pci` and it can no longer reach a log, an audit record, or an error detail — the call stops compiling, and `redact` gives you the masked view instead. Declare your classes with `pithy privacy enable` and `console` closes, deploys refuse to ship past it, and your control plane reports exactly which schemas and fields hold what — derived from the running code, so unmarking a field is a change leadership can see. `pithy privacy scan` suggests what to mark. It never decides for you.

### Patch Changes

- Updated dependencies [[`69b84a8`](https://github.com/pithy-sh/pithy/commit/69b84a8d9b9016969ff317825e398a739fb525c3), [`2ec361e`](https://github.com/pithy-sh/pithy/commit/2ec361e9ab36d3f9a2907e0d5ca14d78914e3d3b), [`fc57559`](https://github.com/pithy-sh/pithy/commit/fc5755924da66f7b01c818084d21ff91ae10602c)]:
  - @pithy-sh/core@0.12.0
  - @pithy-sh/secrets@0.6.0
  - @pithy-sh/ledger@0.5.0

## 0.5.0

### Minor Changes

- [#781](https://github.com/pithy-sh/pithy/pull/781) [`8b9c185`](https://github.com/pithy-sh/pithy/commit/8b9c185a6a9ca6f4a0cbfcdb89632cd0091fc65e) Thanks [@kingmesal](https://github.com/kingmesal)! - Name your tiers and say what they buy. Declare each entitlement once — display name, numbered quotas, boolean features — and read an allowance with `quota()` without knowing which plan the caller is on. Shade any number for one customer from the control plane without taking them off their plan, with a reason on the record and a ceiling you set, or grant one subject the whole product with `unrestricted`, which keeps meaning everything as you add more. The kit counts and refuses what it already stores: emails, bytes, media. Or bill by a count your code owns — payments reports it to the store each period, or each day at its peak, and never tries to count your members for you.

### Patch Changes

- Updated dependencies [[`27d8d53`](https://github.com/pithy-sh/pithy/commit/27d8d5376b755f91496df325815f3239716e4de7), [`68bc375`](https://github.com/pithy-sh/pithy/commit/68bc3754d340acfd495fb8bd28466c27fd5ed1ba), [`5a8fc16`](https://github.com/pithy-sh/pithy/commit/5a8fc166fdfdc0c8a7b157a9b7f76fab2fcee7e6), [`e7f84b3`](https://github.com/pithy-sh/pithy/commit/e7f84b35d35c2cab5fbd9429e23bbf9ca6fd3bf7), [`dcb2d74`](https://github.com/pithy-sh/pithy/commit/dcb2d74b58a0ec7a6ca706b2608839d10d686862), [`f0a13c6`](https://github.com/pithy-sh/pithy/commit/f0a13c65956bf8f58e91c7751362bbcd5c57db04), [`6978c6d`](https://github.com/pithy-sh/pithy/commit/6978c6d10dc231a6f0b9fe114902433bc209f031), [`8b9c185`](https://github.com/pithy-sh/pithy/commit/8b9c185a6a9ca6f4a0cbfcdb89632cd0091fc65e), [`1c9c17d`](https://github.com/pithy-sh/pithy/commit/1c9c17d41cb1661cb86b5ad392bad70f5d786caf), [`fc5ccac`](https://github.com/pithy-sh/pithy/commit/fc5ccac1e8d19689216c8b97db9624bd0e5b6203), [`ae158a1`](https://github.com/pithy-sh/pithy/commit/ae158a1e3103577de9f9e3fb55d7727b4851ef54), [`61a99b9`](https://github.com/pithy-sh/pithy/commit/61a99b9457abaf150a4b0603b1ce597d1a72f489), [`e75c46c`](https://github.com/pithy-sh/pithy/commit/e75c46c5cea94b8f9175a68b5027324ba89a8155), [`1f6517f`](https://github.com/pithy-sh/pithy/commit/1f6517f82c431a61edbe05c46ebb2397fd529dd6), [`1fd60e4`](https://github.com/pithy-sh/pithy/commit/1fd60e43b8dc6947e1e12551981924725894f303), [`30c0c5a`](https://github.com/pithy-sh/pithy/commit/30c0c5ab52e89c535f4dd92d64a66320850480b8), [`e79ccba`](https://github.com/pithy-sh/pithy/commit/e79ccbab8a85dc3b51d0ffd13a082563aa548c9b)]:
  - @pithy-sh/core@0.11.0
  - @pithy-sh/ledger@0.4.0
  - @pithy-sh/secrets@0.5.0

## 0.4.0

### Minor Changes

- [#740](https://github.com/pithy-sh/pithy/pull/740) [`2a4e096`](https://github.com/pithy-sh/pithy/commit/2a4e0960fc4d6417f12de30a6b8fe6b7920d16c7) Thanks [@kingmesal](https://github.com/kingmesal)! - Pithy can be built on by an agent team. `/plugin install pithy@pithy` adds one to Claude Code, a server, a web client, a mobile client and a runner, each on the model you choose, and when it finds something the kit cannot do, it files the issue. Every route now has a published OpenAPI contract, so a client in any language calls Pithy the same way.

- [#682](https://github.com/pithy-sh/pithy/pull/682) [`ec5200c`](https://github.com/pithy-sh/pithy/commit/ec5200c662f6517d515430896b50532e39aedba1) Thanks [@kingmesal](https://github.com/kingmesal)! - A buyer following a payment link from Paddle now lands on an open checkout.
  
  Paddle appends `?_ptxn=<transaction_id>` to a seller's Default payment link for the links it sends itself — past-due dunning mail, a manually-collected invoice, the payment-method-update link it mints for a subscription — and nothing read it. `usePaddleLink` does, and `GET /payments/checkout/resume` answers with the same handoff the minted path returns, so `usePaddleCheckout` opens it unchanged.
  
  The resume route is unauthenticated, because the buyer following a dunning mail days later is usually signed out. It discloses nothing — the client token is publishable, the environment, display mode and success URL are config constants, and the transaction id is the caller's own — and it never reads the transaction from Paddle, so it cannot report whether an id exists.
  
  In `inline` mode the Default payment link must point at a page that renders the frame container; `docs/paddle.md` says so where the link is set. `hosted` refuses, because the buyer is already on Paddle's own checkout.

### Patch Changes

- [#688](https://github.com/pithy-sh/pithy/pull/688) [`7ee04ec`](https://github.com/pithy-sh/pithy/commit/7ee04ec442dff5be58ba7518df1c6567df165515) Thanks [@kingmesal](https://github.com/kingmesal)! - Paddle's transaction and subscription ids have one definition each, and every site in the rail reads it.
  
  Five places decided what a Paddle id was and no two agreed. `verify.ts` held a pattern; `refund.ts`, `refresh.ts` and `subscription.ts` each asked for a prefix instead, which accepts the prefix with nothing after it and an alphabet Paddle does not issue. So one string was a transaction in one module and not one in another. All of them read `isPaddleTransactionId` and `isPaddleSubscriptionId` now, and a sweep keeps those two the only answer.
  
  What this changes for a stored purchase: a `providerTransactionId` holding a bare prefix, or an id in an alphabet Paddle never issues, used to cost a round trip and come back refused on the store's 404. Reconciliation and the pricing read now answer "nothing to say about this purchase" without asking — the same answer they already gave a prefix they did not recognize — and a refund refuses the row by name rather than by Paddle's reply. Nothing Paddle sends can reach those branches, because the column is only ever written from Paddle's own payloads and the one route that takes an id from outside already read the pattern, so this is reachable only by a row somebody wrote by hand.

- [#716](https://github.com/pithy-sh/pithy/pull/716) [`add483b`](https://github.com/pithy-sh/pithy/commit/add483bca549b18ff370f69c7b4308e4fd725727) Thanks [@kingmesal](https://github.com/kingmesal)! - Every command an error or a report names now runs as written, and every `provision --json` ends in one outcome.
  
  One builder, checked against the CLI's own command catalog, spells every `pithy` command an error, a report or a `fix` names: it names the Worker by its `apps/` directory, carries `--with-prerequisites` and the `--set` an option with no default needs, keeps the flags and values a rerun was given — `--json` included, and a caller's value shell-quoted exactly as it was passed, never refused as a placeholder — and never hands over a destructive or production command as a `fix` — that is said as a person's decision instead. A project with no Worker is told to create one first rather than handed a `pithy add` it would refuse.
  
  `pithy secrets provision` provisions every environment, production included, so it is never a `fix` either. `pithy doctor --json` gives `secretBindings.missing[].fix` as `null` for a value the kit composes, and `provision --json` carries `pendingSecretsRemedy` as that decision rather than as a command to run.
  
  `email`, `media`, `payments`, `storage`, `support` and `testers` `provision --json` now end in one outcome. A run that provisioned no environment writes only its error line, on stderr, and exits 3. Stdout is empty, where it used to carry a report. A run that went ahead writes only its report, and the report now carries `exitCode`. A script that read the report after an all-skipped run reads the error line instead.
- Updated dependencies [[`831e3f4`](https://github.com/pithy-sh/pithy/commit/831e3f4cf5e336094bf8f24ef74506bfda5f0282), [`2bcc71a`](https://github.com/pithy-sh/pithy/commit/2bcc71a229e96536a734e9db12ea901d58abbbc4), [`2a4e096`](https://github.com/pithy-sh/pithy/commit/2a4e0960fc4d6417f12de30a6b8fe6b7920d16c7), [`63dab50`](https://github.com/pithy-sh/pithy/commit/63dab50808d8a18a75bc281e4867e3c78b446bfb), [`c91dfae`](https://github.com/pithy-sh/pithy/commit/c91dfae2a3674835e5f222ac34f32d8976371fef), [`add483b`](https://github.com/pithy-sh/pithy/commit/add483bca549b18ff370f69c7b4308e4fd725727), [`c9606a3`](https://github.com/pithy-sh/pithy/commit/c9606a3bfbc2924a2530470e6676547ffabd8669)]:
  - @pithy-sh/core@0.10.0
  - @pithy-sh/secrets@0.4.0
  - @pithy-sh/ledger@0.3.0

## 0.3.10

### Patch Changes

- Updated dependencies [[`5a9588d`](https://github.com/pithy-sh/pithy/commit/5a9588db35a3c9bcb023f0065cec268238794f9a), [`53b2ec9`](https://github.com/pithy-sh/pithy/commit/53b2ec9cd66f7c54d7d3df82d18c9d41d6cb70f1)]:
  - @pithy-sh/core@0.9.0
  - @pithy-sh/ledger@0.2.8
  - @pithy-sh/secrets@0.3.2

## 0.3.9

### Patch Changes

- Updated dependencies [[`b9c624f`](https://github.com/pithy-sh/pithy/commit/b9c624fa227f23dbc97545a03544ef1af5bba182)]:
  - @pithy-sh/core@0.8.0
  - @pithy-sh/ledger@0.2.7
  - @pithy-sh/secrets@0.3.1

## 0.3.8

### Patch Changes

- Updated dependencies [[`aa8b18a`](https://github.com/pithy-sh/pithy/commit/aa8b18a99f9cb17486d34880e83c9b874f6c202d)]:
  - @pithy-sh/secrets@0.3.0

## 0.3.7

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
- Updated dependencies [[`f730971`](https://github.com/pithy-sh/pithy/commit/f7309714305292d57244b93a33487e5f776c29d5)]:
  - @pithy-sh/ledger@0.2.6

## 0.3.6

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
  - @pithy-sh/ledger@0.2.5

## 0.3.5

### Patch Changes

- [#629](https://github.com/pithy-sh/pithy/pull/629) [`0af7119`](https://github.com/pithy-sh/pithy/commit/0af7119842e77db3cf3b45bb982660e502b86313) Thanks [@kingmesal](https://github.com/kingmesal)! - Every capability reports the package that supplies it, beside the version it already reported. `GET /control-plane/manifest` carried a version per capability and no package name, and a version is only actionable joined against a release feed keyed by package — so a client had to derive one from the capability's name. `@pithy-sh/<name>` is right for most capabilities and wrong for the one that matters: the seam is named `controlplane` and ships inside `@pithy-sh/core`, so the guess asked about a package that has never been published, the join came back empty, and empty is indistinguishable from *up to date* for the most frequently released package in the feed. Each capability now sets `package` from its own generated `PACKAGE_NAME`, stamped from its own `package.json` — never derived from `name` by the framework, because a capability name and a package name are different kinds of thing and one package may ship more than one capability. `package` and `version` are null together, which is the adopter's own `app` capability: a name, no package, no version. The field is optional on the wire, so a manifest produced by a Worker deployed before this parses whole and reads as null, and a client falls back to whatever it guessed before rather than losing every pane over one key. A repo-wide gate enumerates the capability packages from the source tree and fails when one declares a package that is not its own `package.json` name, or reads the constant from a sibling. That second half asks where the import lands — it resolves the specifier against the capability's own directory and requires the result to be that package's `src/version.generated` — rather than matching the spellings a well-behaved import has. Matching shape cannot hold this claim: `.` is an ordinary character in a directory name, so a `..` segment is indistinguishable from a descent, and `../../core/src/version.generated` satisfies every pattern written to exclude exactly it.
- Updated dependencies [[`0af7119`](https://github.com/pithy-sh/pithy/commit/0af7119842e77db3cf3b45bb982660e502b86313)]:
  - @pithy-sh/core@0.7.3
  - @pithy-sh/ledger@0.2.5
  - @pithy-sh/secrets@0.2.6

## 0.3.4

### Patch Changes

- Updated dependencies [[`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`32186ff`](https://github.com/pithy-sh/pithy/commit/32186ff9efe385665496f1ecafe315f4e248ae3a)]:
  - @pithy-sh/core@0.7.0
  - @pithy-sh/secrets@0.2.4
  - @pithy-sh/ledger@0.2.4

## 0.3.3

### Patch Changes

- [#576](https://github.com/pithy-sh/pithy/pull/576) [`7d9a7c4`](https://github.com/pithy-sh/pithy/commit/7d9a7c48e26dffd9d1062af0b743049b967e78e1) Thanks [@kingmesal](https://github.com/kingmesal)! - A release now publishes what it built.
  
  `release:local` never ran a build. It versioned the packages and published whatever `dist/` was lying in the checkout, so the 2026-09-14 release put twenty-two packages of weeks-old compiled code on npm under fresh version numbers — and `@pithy-sh/organization`, never built in that checkout at all, with no `dist/` and every deep import resolving to nothing.
  
  This is those twenty-two, republished from a build. Nothing in the source changed; the artifact did.
  
  The release builds now, after the bump and before the publish, and packs every tarball through the gate CI already ran. `packFaults` gains the one question a tarball can answer about how old its build is: the version compiled into `dist/version.generated.js` must be the version being published.
- Updated dependencies [[`7d9a7c4`](https://github.com/pithy-sh/pithy/commit/7d9a7c48e26dffd9d1062af0b743049b967e78e1)]:
  - @pithy-sh/core@0.6.1
  - @pithy-sh/ledger@0.2.3
  - @pithy-sh/secrets@0.2.3

## 0.3.2

### Patch Changes

- Updated dependencies [[`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2), [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2), [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2), [`afc4235`](https://github.com/pithy-sh/pithy/commit/afc4235968d9d6b31470a356da1a95936a6fe98c), [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2)]:
  - @pithy-sh/core@0.6.0
  - @pithy-sh/secrets@0.2.2
  - @pithy-sh/ledger@0.2.2

## 0.3.1

### Patch Changes

- Updated dependencies [[`0657549`](https://github.com/pithy-sh/pithy/commit/0657549d250a2f97c591d7ab1336f0e019d72831)]:
  - @pithy-sh/core@0.5.0
  - @pithy-sh/ledger@0.2.1
  - @pithy-sh/secrets@0.2.1

## 0.3.0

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

- [#546](https://github.com/pithy-sh/pithy/pull/546) [`caab3fa`](https://github.com/pithy-sh/pithy/commit/caab3fab1c08b7f4b8f515c03d7d58e08e4f7bae) Thanks [@kingmesal](https://github.com/kingmesal)! - The Google rail verifies through `core/http/oidcWebhook`, and an anonymous flood buys one key fetch.
  
  There were two OIDC verifiers in the kit — `payments/src/rails/google/oidc.ts` and the core module [#518](https://github.com/pithy-sh/pithy/issues/518) generalized out of it — and they could drift. That is the shape of [#501](https://github.com/pithy-sh/pithy/issues/501), [#513](https://github.com/pithy-sh/pithy/issues/513) and [#519](https://github.com/pithy-sh/pithy/issues/519), and it matters more here, because the thing that can drift is an authentication boundary.
  
  The rail is now Google's specialization and nothing else: its issuers, its JWKS URL, its audience, and a claims predicate for the service-account pair it asserts. No JWT parsing, no JWKS fetching, no signature verification of its own. The reduction is not like-for-like — core was hardened past the original, so the rail gains `nbf`, a refusal of a non-finite skew or TTL rather than a silent fail-open, and an absurd `exp` that refuses instead of throwing a bare `RangeError` and turning a forgery into a 500.
  
  **`resetGoogleJwksCache` is gone, and with it the module-global it existed to reach.** The store is now built once per composition and threaded to the rail, so two apps in one process do not share one — which is what the export was working around.
  
  **The flood a public webhook actually attracts is answered, not the one that is easy to test.** A cache keyed on the issuer's URL answers a forger who copies a published `kid`; it does nothing about an invented one, because a `kid` miss is a refresh and the `kid` is attacker-chosen and unauthenticated. So a 49-byte token naming `kid: <uuid>` bought a round trip to the issuer, 1:1, until the issuer rate-limited us and genuine deliveries failed alongside the forgeries — with `core/upstream_failed` passing through to a 502 that Pub/Sub retries into the same path.
  
  `JwksCache` now decides that: **`claimRefresh(url, seconds)` asks whether the endpoint may be consulted and records the answer in one act**, so a concurrent burst grants exactly one ask. `resolveKey` claims the window before fetching, so a failing issuer costs one attempt per window rather than one per delivery, and a miss inside the window is refused without an outbound request — 401 when keys are held, because the issuer does not publish that `kid`, and 502 when none are, because we genuinely could not look. Measured through the real route: 40 deliveries naming 40 invented `kid`s, one round trip.
  
  The cost is stated rather than hidden: a genuinely new signing key can be refused for up to `OIDC_JWKS_MIN_REFRESH_SECONDS` (60), which is inside every issuer's rotation overlap, and a redelivery picks it up.
  
  **A key that will not import is the sender's fault, not the issuer's.** A non-RSA `kty` and a failing `importKey` both refuse as unverified — 401, audited — rather than as upstream. The key is reached because an unverified header's `kid` selected it, so answering 502 would let an anonymous caller choose a pass-through code: out of the audit trail, and into indefinite retry.
  
  **Breaking, for anyone implementing `JwksCache`**: the interface has a third required method. An implementation that only stores and returns keys must now also answer whether a refresh may happen; returning `true` unconditionally restores the old behavior and the old hazard with it.

- [#546](https://github.com/pithy-sh/pithy/pull/546) [`caab3fa`](https://github.com/pithy-sh/pithy/commit/caab3fab1c08b7f4b8f515c03d7d58e08e4f7bae) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy secrets ls` and `pithy doctor` stop asking for credentials the configuration has turned off.
  
  One `doctor` run contradicted itself: it reported `SUPPORT_BUCKET (r2) declined in pithy.config.ts — Attachments are off, so nothing would ever be written to it`, and then asked for the R2 credential whose only purpose is reaching that bucket. Elsewhere it listed Apple and Facebook credentials for a project whose auth composes Google and GitHub and nothing else.
  
  The list reads as a checklist, so an operator could not tell *not yet done* from *will never apply*, and every run re-raised the same settled questions. The prose softened it — *"fine to leave until you need it"* — but softening a line is not the same as not printing it, and *until you need it* is wrong for a credential the configuration has already refused. A report that lists things which cannot matter trains the reader to skim, which is what a bring-up checklist must not do.
  
  A capability now declares which of its secrets its own configuration has put out of reach, and both surfaces read it. `auth` names a provider that is not enabled; `support` reuses the predicate that already suppresses the bucket binding, so the three settings behind it cannot drift from the credential; `payments` names the case where every rail is off.
  
  **A credential is only hidden when nothing can reach it, and that question is asked per environment.** A provider gated on `compositionEnvironment() === "prod"` reads as disabled to a CLI that composes once with no environment stamped — so the fix, written naively, hides the credential production needs and drops it from the outstanding work. Applicability is therefore resolved once per declared environment and unioned: in reach anywhere is in reach. A configuration that will not load contributes a permissive answer rather than being skipped, because skipping narrows toward hiding.
  
  The per-stanza check keeps its own answer. Where one Worker declines a binding and another does not, the credential is still outstanding for the second and silent for the first — a project-wide union alone would have printed, under the first Worker's own decline, a finding it could never close.
- Updated dependencies [[`caab3fa`](https://github.com/pithy-sh/pithy/commit/caab3fab1c08b7f4b8f515c03d7d58e08e4f7bae), [`3e55d2f`](https://github.com/pithy-sh/pithy/commit/3e55d2f467527c5f329b47e81c3d150c701feef9)]:
  - @pithy-sh/core@0.4.0
  - @pithy-sh/ledger@0.2.0
  - @pithy-sh/secrets@0.2.0

## 0.2.1

### Patch Changes

- [#531](https://github.com/pithy-sh/pithy/pull/531) [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy secrets create` asks a `json` secret one field at a time, instead of one blind blob.
  
  It prompted once, masked, for a whole JSON document — brackets and all, unseen, with no feedback until the last character and then `Secret 'payments-provider-credentials' is not valid JSON.` It landed hardest on the credentials nothing can mint: a payment rail's keys, an OAuth client secret, taken by a human from somebody else's console and entered once.
  
  On a terminal the registry entry's schema is now walked and each field asked for on its own, using that field's own `.describe()` as the question. Every field is masked, with no exceptions — these values arrive by paste, so masking costs an operator nothing they were going to use. What the answers assemble into goes through `validateSecretValue` like any other value: one parse gate, unmoved.
  
  Which blocks of a bundle get asked for is the capability's answer, not the CLI's guess. `PaymentsProviderCredentials` is five optional rail blocks and only `pithy.config.ts` knows which two are on, so `payments()` states it on the new `Capability.secretBranches` seam and the CLI reads it. One configured rail is named and asked for; several become a checkbox of exactly those; a rail that is off is never offered and never written. The keys happen to match the toggles one-for-one today, and matching them by name would have been right by luck.
  
  Piped input is untouched: one whole JSON document, byte for byte, because that is what CI and agents send. A schema the walk cannot render falls back to the single prompt — refusing to ask is fine, guessing a shape is not.
  
  Three things a per-field prompt has to get right, and it now does. **A field is asked for on its own line only once somebody has said it fits on one.** A masked prompt truncates a longer paste to a single line — the first if your terminal sends carriage returns, the last if it sends newlines, both measured against the real prompt under a real pty — and the surviving fragment satisfies `z.string().min(1)`, so the corrupt bundle passes validation and surfaces as a signature that never verifies. So every string field of every `json` secret now declares itself, `.meta({ multiline: true })` or `.meta({ multiline: false })`, and a repo-wide test fails any field in the kit that has not. Apple's and Google's private keys say they span lines; a secret with one among the blocks you configured is asked for as a single JSON document instead. **A field that has said nothing is treated exactly the same way** — in your own registry that is what keeps a value nobody classified out of a single-line prompt. A field marked single-line and handed a PEM anyway is refused at the prompt, by name. **An update says what it replaces every time**, not only when a checkbox renders: the value is sealed under a master key the CLI cannot read, so a block for a rail you switched off is dropped by the write — and the project down to one rail, which gets no checkbox, was the case that most needed telling. **And a failed field is named where an operator can read it** — on the problem line, not in `detail`, which reaches no surface at all.
  
  **`pithy secrets` asks two questions about your terminal, and keeps them apart.** *Is a document being piped to me* is stdin's answer and nobody else's — a pipe, a heredoc, a file, with `--json` or without, into a terminal or into a file, all read the same document the same way. *May a prompt be drawn* is stdout's and `--json`'s. One boolean for both is how a multiselect ended up behind a check on stdin alone, and how the first fix for that turned `--json` on a terminal, and any run with output redirected to a file, into a silent unmasked read of the operator's terminal for a credential. Both questions are now named separately, and the case with neither a document nor a way to ask refuses and says how to pipe one, rather than reading the terminal or waiting forever.
  
  `pithy doctor` also names a command that runs, once. A `cf-secrets-store` secret nothing can mint gets a `pithy secrets create` line, and for a **`global`** one that line no longer carries `--env` — a value identical in every environment cannot be narrowed to one, so `pithy secrets create <name> --env prod` was refused by the rule and the adopter got a second complaint instead of a value. That line is now printed **once for the Worker** rather than once per environment: it named every stanza short of the secret in three identical sentences, and an adopter following them in order could run exactly one before `Secret 'X' already exists.` And `pithy secrets provision` is named only for what it actually creates — the values the kit composes and the master key. A `bootstrap` secret of your own is read from its binding and composed by no step, so it gets the `create` line rather than a command that would create nothing for it ([#517](https://github.com/pithy-sh/pithy/issues/517)).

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
- Updated dependencies [[`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5)]:
  - @pithy-sh/core@0.3.0
  - @pithy-sh/secrets@0.1.6
  - @pithy-sh/ledger@0.1.6

## 0.2.0

### Minor Changes

- [#505](https://github.com/pithy-sh/pithy/pull/505) [`ac4db92`](https://github.com/pithy-sh/pithy/commit/ac4db92f6549c57c88b68d68eccaa552480ec437) Thanks [@kingmesal](https://github.com/kingmesal)! - **Organization billing without first declaring user billing.** `payments`' `billingSubject` is required, offers two values, and refused one of them — so the only route to a B2B project's own billing model was `pithy add payments --set billingSubject=user`, a value that is wrong for the project, followed by a hand-edit. The end state was right and both refusals that produced it were right. The path was the bug: an adopter's git history recorded a command naming the mode they did not want, and a regeneration audit had to explain why.
  
  `pithy add payments --set billingSubject=organization` is now taken. It writes the choice, scaffolds `apps/<worker>/src/billing/subject.ts` exporting a `resolveSubject`, imports it, and passes it to `payments(...)`. One line of output says the rest: that file is scaffolded, not written, and this Worker refuses to boot until it answers which organization a caller is acting for.
  
  **The scaffold is a marked absence, never a working stub.** A resolver returning nothing would compose cleanly and then deny every entitlement gate — indistinguishable from a customer who has not paid, with a support ticket from a paying company as the first symptom. So the scaffolded resolver answers nothing and is branded unimplemented, and `@pithy-sh/payments` refuses the Worker's entrypoint while the brand is on it. Composition still accepts it, which is what keeps `pithy migrate`, `deploy`, `doctor` and `upgrade` working in the project the scaffold just landed in — every one of them evaluates that config to learn what the Worker composes. Composing `organization` with **no** resolver at all is refused at composition exactly as before.
  
  `Capability` gains an optional `boot` hook for that distinction. `createBackend` is assembled by tooling as well as by Workers; `createEntrypoint` is only ever called by a Worker's own entry, so `boot` is where a capability refuses a composition that must load and must never serve.
  
  **Re-running writes nothing.** The registration is already there, the import is already bound, and a file at the seam's path is the adopter's whatever it contains — three independent guards, because losing a resolver somebody wrote is worse than the bug this fixes.
  
  A manifest declares this with `choicesNeedingSeam`, naming a seam from `CONFIG_SEAMS` — a closed set in `@pithy-sh/core`, so the identifier, the path and the import specifier that reach the adopter's TypeScript are the kit's and never a package's free text. `choicesNeedingCode` stays for a choice the kit cannot scaffold; a choice states one or the other, never both.

### Patch Changes

- Updated dependencies [[`ac4db92`](https://github.com/pithy-sh/pithy/commit/ac4db92f6549c57c88b68d68eccaa552480ec437)]:
  - @pithy-sh/core@0.2.0
  - @pithy-sh/ledger@0.1.5
  - @pithy-sh/secrets@0.1.5

## 0.1.5

### Patch Changes

- [`1b3a116`](https://github.com/pithy-sh/pithy/commit/1b3a116e2f21d9c80fa1e494270205f7f8224c2c) Thanks [@kingmesal](https://github.com/kingmesal)! - Every distributed file carries its SPDX notice.
  
  The source stamper has always run on `src`. Nothing stamped what is built from it — tsdown drops a file's leading comment on emit, and `tsc --emitDeclarationOnly` drops one that is not attached to a declaration — so the `.js` and `.d.ts` an adopter actually opens carried no notice while every source file did. The tarballs have always shipped `LICENSE` and declared a license, so nothing was ever unlicensed; what was missing is the notice on the artifact.
  
  Both halves are stamped now, from **the package's own declared license**, through the same `buildHeader` that writes source. `@pithy-sh/audit` is `FSL-1.1-MIT`, so this is not a formality: a notice fixed at MIT would have put the wrong terms on its compiled output while its source read correctly.
  
  `bun run verify-published` refuses a tarball shipping a `dist` file without one.
  
  No code changed in this release for most of these packages — the bytes differ only by the two comment lines at the top of each built file.
- Updated dependencies [[`82bb9a0`](https://github.com/pithy-sh/pithy/commit/82bb9a0ce3a70ac0f66cc86d8b7bae64f9a3109e), [`509d921`](https://github.com/pithy-sh/pithy/commit/509d921580b6630d27a7534f29206e8e8a4d3678), [`1b3a116`](https://github.com/pithy-sh/pithy/commit/1b3a116e2f21d9c80fa1e494270205f7f8224c2c)]:
  - @pithy-sh/core@0.1.5
  - @pithy-sh/ledger@0.1.4
  - @pithy-sh/secrets@0.1.4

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

- [#485](https://github.com/pithy-sh/pithy/pull/485) [`c8e45ba`](https://github.com/pithy-sh/pithy/commit/c8e45baeac30231559ba53dba4b7b9a4a10cd46a) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add` declares the capability on the Worker that composes it, and refuses a choice it cannot write.
  
  **A capability now lands in `apps/<worker>/package.json`.** The import goes into that Worker's `pithy.config.ts`, so that is what depends on it — which is where `pithy init` already puts `@pithy-sh/core` and where `pithy ui add` already writes. Declared only at the root, it resolved by hoisting, and under a package manager that does not hoist it was not linked beside the Worker at all: a fresh sequence of adds failed part-way and then succeeded on a retry, because the failed run left the package on disk. A first-day failure nobody could reproduce afterwards. The install still runs at the root, where the lockfile is; only the declaration moved, at the range the root resolved.
  
  It also makes the Worker's manifest true. The composed config is per-Worker by design — two Workers are meant to compose different sets — and one shared root dependency list cannot say what either is made of.
  
  **`pithy add payments --set billingSubject=organization` is refused rather than written.** That mode needs a `resolveSubject` seam saying which organization a caller is acting for; the capability refuses to assemble without one, deliberately, because a capability that guessed would key a company's plan to whoever signed in first. `pithy add` renders JSON and cannot render a function, so it was writing the one composition the kit is designed to reject — and since every command begins by loading the config, the add bricked the project. It now stops at the flag and names the two steps.
  
  Capabilities can declare this themselves: a manifest's `configOptions[].choicesNeedingCode` maps a choice to the sentence explaining what to do instead.
- Updated dependencies [[`9579441`](https://github.com/pithy-sh/pithy/commit/9579441c0cd49bb690f21451a8ec07460e1220d9), [`24d3245`](https://github.com/pithy-sh/pithy/commit/24d32459145ccedd8b2c3b6cf715646acdfdabaa), [`800abda`](https://github.com/pithy-sh/pithy/commit/800abdaae3ef4b584c3b0060642d49ebd098fa67), [`c8e45ba`](https://github.com/pithy-sh/pithy/commit/c8e45baeac30231559ba53dba4b7b9a4a10cd46a), [`8ed1f95`](https://github.com/pithy-sh/pithy/commit/8ed1f958925f6987a1cc357225631b56221d5621)]:
  - @pithy-sh/core@0.1.3
  - @pithy-sh/ledger@0.1.3
  - @pithy-sh/secrets@0.1.3

## 0.1.2

### Patch Changes

- [`b8673f3`](https://github.com/pithy-sh/pithy/commit/b8673f3a08377ecaff9f43aad600d6aae0660ef4) Thanks [@kingmesal](https://github.com/kingmesal)! - Every package installs from npm. Twenty of them did not.
  
  `0.1.0` and `0.1.1` published their dependencies on sibling packages as `workspace:*`. That is a Bun, pnpm and yarn convention, and **npm does not implement it** — measured both ways, `npm pack` leaves it verbatim from the package directory and from the repository root with `-w`. Changesets publishes through `npm publish`, so the range reached the registry unrewritten and no resolver could do anything with it. `bun add @pithy-sh/cli` failed before installing anything. Only `core` and `ui-react` worked, because they depend on no sibling.
  
  Internal dependencies now carry a concrete range, which Changesets already maintains across releases, and which still resolves to the workspace locally — a package's siblings link exactly as before.
  
  **Nothing in this repository could have caught it.** Every test here runs inside the workspace, where `workspace:*` resolves perfectly; the range is only wrong once it leaves. So the check moved to where the evidence is: `verify-published` now extracts the manifest from a real tarball rather than reading the one on disk, and fails on a workspace range in anything a consumer installs. A devDependency keeps it, because a consumer never installs one.
- Updated dependencies [[`b8673f3`](https://github.com/pithy-sh/pithy/commit/b8673f3a08377ecaff9f43aad600d6aae0660ef4)]:
  - @pithy-sh/core@0.1.2
  - @pithy-sh/ledger@0.1.2
  - @pithy-sh/secrets@0.1.2

## 0.1.1

### Patch Changes

- [`dfda7b2`](https://github.com/pithy-sh/pithy/commit/dfda7b25c897f3fe30ad7d498dde1216a25edc09) Thanks [@kingmesal](https://github.com/kingmesal)! - Released from CI, with provenance.
  
  Every package's first release was cut from a laptop, and a laptop has no OIDC identity to attest with — so `0.1.0` carries no provenance. This one is built and published by the release workflow over npm trusted publishing, so `npm audit signatures` can verify each tarball came from this repository, from `main`, from the workflow that claims it.
  
  No code changed. The difference is what an adopter can prove about what they installed.
- Updated dependencies [[`dfda7b2`](https://github.com/pithy-sh/pithy/commit/dfda7b25c897f3fe30ad7d498dde1216a25edc09)]:
  - @pithy-sh/core@0.1.1
  - @pithy-sh/ledger@0.1.1
  - @pithy-sh/secrets@0.1.1

## 0.1.0

### Minor Changes

- [#314](https://github.com/pithy-sh/pithy/pull/314) [`5d2eae2`](https://github.com/pithy-sh/pithy/commit/5d2eae2d68a3f7cb03f0bbd9164a21bf1324b414) Thanks [@kingmesal](https://github.com/kingmesal)! - Sell through Lemon Squeezy. A fourth payments rail — hosted checkout, the customer portal, signed webhooks, and reconciliation — resolving to the same entitlements as Apple, Google, and Stripe, with the merchant of record handling your tax.
  
  Apple, Google, and Stripe all leave the adopter as merchant of record: you own the tax registration, the VAT thresholds, the invoices, and the chargebacks. Lemon Squeezy owns all of it. That is the whole reason to reach for this rail, and it is a commercial difference rather than a technical one — the entitlements it produces are the same entitlements, resolved by the same writer.
  
  `rails.lemonSqueezy` turns it on, a product carries `lemonSqueezy: { variantId }`, and the credential bundle gains an optional `lemonSqueezy` block with `apiKey`, `webhookSecret`, and `storeId`. `POST /payments/webhooks/lemon-squeezy` takes the deliveries. `/checkout` and `/portal` now pick a rail from the product's declared blocks rather than assuming Stripe, and a product sold on both takes a `rail` field — which a client may name, because a rail decides who takes the money and not how much or on whose behalf.
  
  **Two things about this store are unlike the other three, and both are visible in your data.** Lemon Squeezy numbers each object type from one, so ids are namespaced in `provider_transaction_id` — `subscription:90001`, `subscription_invoice:8001`, `order:7001` — because a bare id would fuse an order and an invoice into one row. And it splits money from subscription state at the source, with no latest-invoice pointer to join them by, so a subscription writes one `role = 'state'` row carrying access and one `role = 'charge'` row per billing invoice carrying the money. Only `charge` rows fulfill a `grants` clause, so N renewals credit exactly N times.
  
  `role` is new on `pithy_payments_purchases` and defaults to `charge`, which is what every other rail writes for every row.
  
  Its webhook signature is a bare HMAC over the received bytes with no timestamp, so there is no freshness window to enforce and the verifier takes no clock — replay protection rests entirely on the existing `UNIQUE (rail, providerEventId)` insert. A refund revokes: Lemon Squeezy issues them on its own for a chargeback or a tax dispute, and the entitlement goes back with the money. A store shared between `dev` and `staging` is fenced by an environment stamp the checkout writes and the rail reads back, so one deployment never projects another's purchases.
  
  There is no client-submittable receipt. Lemon Squeezy order ids are sequential integers, so `verify` refuses rather than letting any authenticated caller claim an order by counting; purchases land through the webhook alone, and a return page shows a pending state instead of posting a receipt.

- [#254](https://github.com/pithy-sh/pithy/pull/254) [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729) Thanks [@kingmesal](https://github.com/kingmesal)! - Payments declared no control-plane read, so purchases and entitlements were unreachable.
  
  Its entire management surface was `POST entitlements/grant` and `POST entitlements/revoke` — a console that could comp an entitlement and take one back, and could never list one. The purchase log was reachable only through `requireAuth()` routes, which a management credential can never satisfy: the seam leaves `c.var.auth` null by design. Measured in the first adopter against a live manifest, its Purchases, Entitlements and Subscriptions panes all computed `access=absent` and dropped out of the rail. Not blocked, not refused. **Absent** — which no grant restores and no seed repairs, because there was no route to grant a scope to.
  
  Four reads, three scopes, under `admin/` because the buyer-facing surface already owns `/payments/purchases` and `/payments/entitlements`:
  
  - `GET {base}/admin/purchases` — `payments:purchases:read`. Paged, newest first, filtered by account, store, status or store environment.
  - `GET {base}/admin/subscriptions` — `payments:subscriptions:read`. The same rows narrowed to the ones that renew, so a renewal tool can be granted the forward-looking half without a customer's whole order history.
  - `GET {base}/admin/entitlements` — `payments:entitlements:read`. What accounts hold, whether it grants right now, whether a human wrote it, and which purchase is the reason.
  - `GET {base}/admin/entitlements/:userId` — the same, for one account, unpaginated.
  
  The shape is `@pithy-sh/ledger`'s, deliberately: keyset pagination through core's cursor helper, a Zod object per response in `http/responses.ts`, projections in `http/view.ts`, the read model in `admin/read.ts` beside the primitive rather than inside it, and every read audited — a credential quietly paging every account's commerce otherwise leaves no trace anywhere.
  
  **The stored provider payload is not projected, and it is not selected.** It is the one column payments owns that is a bearer artifact, and on Stripe a document carrying the buyer's email address, name and billing details. Every management query names its columns and that one is not among them, so a receipt never reaches the Worker's memory on a read. That is this capability's answer to the question `@pithy-sh/email` answers by masking a recipient: payments stores no direct personal identifier of its own — the only identity column is the opaque `userId` a management client must already name — so the field that would have carried an address is refused outright rather than masked.
  
  `payments_0001_purchases` carries the three indexes these were written for. The purchases primary key is a text UUID, so it is unique but not monotonic and is no use as a sort; without the indexes every page of a purchases pane would sort a customer's entire order history to return twenty-five rows. `down` drops all three and is tested, as is the query plan.
  
  The gate is `admin/coverage.ts` and it states the invariant rather than listing routes: **every table payments stores decides, where it is defined, whether a management client may read it — and every resource the control-plane surface can write, it can also read.** The decision is typed as a total map over the table set, so a fifth table does not compile until somebody makes it; the test checks a table declaring a scope has a `GET` demanding exactly that scope, and that no write is left without a read. Payments was the only capability in the kit with that gap.

- [#304](https://github.com/pithy-sh/pithy/pull/304) [`da4525b`](https://github.com/pithy-sh/pithy/commit/da4525b6097fb2f8eca3a06b4a0e02ad66634b3d) Thanks [@kingmesal](https://github.com/kingmesal)! - The catalog never reached the control plane, so a grant was an unvalidated free-text key.
  
  Each product carries the entitlement keys it grants, and that is a dropdown: *Pro (subscription) → grants `pro`*. It was projected in exactly one place — `clientProjection`, inlined into the adopter's own client bundle — so it reached their players' browsers and never a management client. A console offering "comp this person an entitlement" had nothing to populate a list from, and `EntitlementGrantRequest.entitlement` took a key nothing compared to anything. An operator who meant `pro` and typed `pr` got a 200, a row, and a customer who stayed locked out. Invisible on both sides, and permanent until somebody read the table — a bad failure for a support action whose whole premise is that the person is already unhappy.
  
  **`GET {base}/admin/catalog` — `payments:catalog:read`.** Its own scope, granted separately, because reading what a project sells is not reading what anybody bought: this route names no account and no transaction and answers identically against a database with no rows in it. It publishes each product's `id`, `type`, `name` and `entitlements`, and that is all — strictly less than the browser projection, which also carries the Stripe price id. No price, no store SKU, no rail identifier, no `grants` block: `clientProjection`'s own argument for keeping the SKUs and the economy server-side is the specification, and a management client filling a list of comp-able things needs less again. The rule is enforced as an invariant rather than a field list — every string and number in the response must be one of those four facts about some product — so a field added later carrying a price fails whatever it is called.
  
  **And the grant validates against it.** `POST {base}/entitlements/grant` refuses a key no product grants with `payments/entitlement_not_in_catalog`, a 400 naming the key. 400 rather than the 404 a missing SKU gets: a grant names the vocabulary gating code is written in, not a resource. The refusal echoes the key the caller sent and never the set it got wrong — what a project sells is a separate disclosure, behind the scope above.
  
  **Gating on a key nothing sells stays possible, and is now declared.** `manualEntitlements` in the payments config lists the keys the control plane may grant with no product behind them — a beta flag, an internal tier, a founder comp — and they are offered on the catalog read beside the products, so a console does not omit from its list the very keys it would then submit. The escape is explicit rather than achieved by not checking: with it empty, every key outside the catalog is refused. Only grants are constrained. A revoke of a key the catalog has since dropped stays legal, or a catalog edit would be irreversible for every account still holding it.
  
  **An empty catalog is a state, not an empty list.** A project that sells nothing and declares nothing answers `{ enabled: false }` — the same modeled answer `clientProjection` gives, so "composed with nothing to sell" reads as itself rather than as a dropdown that came back broken. A catalog that failed to *load* is a non-200 or a body that does not parse, which no branch on `enabled` can confuse it with.

- [#314](https://github.com/pithy-sh/pithy/pull/314) [`5d2eae2`](https://github.com/pithy-sh/pithy/commit/5d2eae2d68a3f7cb03f0bbd9164a21bf1324b414) Thanks [@kingmesal](https://github.com/kingmesal)! - Apply a discount at checkout, report the rate it buys and when it ends, and mint one from a shape that says what it means.
  
  `grep -rn "coupon\|promotion_code\|discount" packages/payments/src` returned nothing before this. Stripe supports coupons and promotion codes, Lemon Squeezy supports discounts, and the capability could express neither — so an adopter offering a startup rate, a launch discount or a comped first year had no path through it at all.
  
  **Applying works with creation unimplemented, and that is a property rather than a coincidence.** `POST /payments/checkout` takes an optional `discountCode` and hands it to the store unchanged; an adopter whose codes are minted by hand in a provider dashboard is fully served by that half alone. Nothing here computes a discounted amount. The provider is the authority on what is owed, and a second calculation would be a second answer to the one question a customer checks against their card statement.
  
  An invalid or expired code is refused as `payments/discount_invalid` (400) naming the code — never as a generic checkout failure. A customer told "something went wrong" concludes their card was declined and stops trying; one told their code was not accepted removes it and buys.
  
  **`GET /payments/pricing` is the half that stops a bill changing unannounced.** It reports what the caller's own subscription pays now, what it pays once the discount ends, and the date. A capability that could apply a discount but not report its end date would have shipped the half that creates the surprise: from a customer's seat, a rate that silently lapses is indistinguishable from a billing error.
  
  **`POST /payments/admin/discounts` mints one, from a normalized shape that names what things mean rather than mirroring whichever provider was implemented first.** That constraint is load-bearing, because the two stores agree on the concept and disagree on the fields in ways that are invisible until somebody is charged wrongly:
  
  - **Duration is counted in billing periods** — what a customer experiences. Stripe counts *months*, so the Stripe rail multiplies by the plan's interval; Lemon Squeezy counts *periods*, so its rail passes the number through. `billingInterval` is therefore **required** on a repeating discount rather than assumed: on an annual plan, `12` is one year on one rail and twelve years on the other. A test pins an annual plan producing `144` for Stripe and `12` for Lemon Squeezy from one set of terms.
  - **`redeemableUntil` stops a *claim*, never a discount already claimed.** It lands on Stripe's Promotion Code and not its Coupon — the same word one level up would end an existing customer's rate on the date — and on Lemon Squeezy's `expires_at`, which already means that.
  - **A fixed amount in a currency the store does not sell in is refused at creation**, naming both. The store accepts it and fails at *redemption*, so the adopter who could fix it never sees the error and the customer who cannot does.
  
  Creation sits behind `payments:discounts:create`, granted separately from the entitlement writes, and emits its own audit event: minting a discount is an administrative act with a cost attached. `GET /payments/admin/discounts` reads back what was issued behind its own narrower `payments:discounts:read` — a management client that can create a code and never see it leaves a pane computing *absent* rather than blocked, which no grant repairs ([#247](https://github.com/pithy-sh/pithy/issues/247)). Neither reaches a browser: what an adopter has issued is a commercial fact, and the client projection draws the same line here it draws for SKUs and the `grants` block.
  
  `lemonSqueezy.storeCurrency` is optional and does one thing: it lets a fixed-amount discount in another currency be refused when it is created rather than when a customer redeems it. Without it the store accepts the object and fails at redemption, so the error arrives at the buyer instead of at the adopter who could fix it.
  
  The kit provides the verb; the adopter provides the policy. Who may be offered a code, what it is worth, where that offer is recorded and when it stops being advertised are commercial decisions with a company's pricing behind them.

- [#314](https://github.com/pithy-sh/pithy/pull/314) [`5d2eae2`](https://github.com/pithy-sh/pithy/commit/5d2eae2d68a3f7cb03f0bbd9164a21bf1324b414) Thanks [@kingmesal](https://github.com/kingmesal)! - `getEntitlements` reports a failed read as a failure, not as an empty entitlement list.
  
  It answered `[]` for an unreachable Worker, a proxy's HTML error page, a 500, and a body that failed its own type guard — the same answer it gives for a customer who genuinely holds nothing. It was the only reader in the client that discarded a `PaymentsResult`; `call` had already built the failure, with `PAYMENTS_UNREACHABLE` and `PAYMENTS_UNREADABLE` distinguished, before the last line threw it away.
  
  Failing shut is right for a **lock** — a paywall that cannot reach the Worker must show the paywall, and the server's `requireEntitlement()` is the boundary either way. It is wrong for a caller that **names** the plan. Free is the floor of every ladder: it carries no entitlement key and matches unconditionally, so `[]` is a positive assertion that this customer is on the cheapest tier. A screen rendering that from a failed read tells an Enterprise customer they are on Free, and offers to sell them an upgrade to something they already pay for.
  
  So `getEntitlements` returns `PaymentsResult<readonly EntitlementView[]>`, like every other reader in the file. Callers that want fail-shut keep it in one visible line — `result.ok ? result.value : []` — which reads as the decision it is rather than as the absence of one. `useEntitlement` and `useSubscription` gain a `readFailure`, distinct from both in-flight and empty, and the scaffolded subscription screen no longer renders "Nothing yet." over a read that never happened. A test holds the module to it, so a fifth producer fails the build rather than repeating this.
  
  Found building `pithy-sh/dashboard`, whose rail names the visitor's plan beside the panes that plan unlocks.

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

- [`3a75222`](https://github.com/pithy-sh/pithy/commit/3a752227e5030eb8f01668e1540a057b26cad163) Thanks [@kingmesal](https://github.com/kingmesal)! - Let a browser name a scope without acquiring `ExecutionContext`.
  
  A scope name is a string an admin client is supposed to know. The whole control-plane design has a client discovering a Worker's admin routes from the manifest and naming the scope each needs — `pithy-sh/dashboard` renders what a connection may do from these constants, and writes its `pithy dashboard connect --scope …` command from them, in a Vite client with the DOM lib and no Workers types.
  
  It could not. Four capabilities declared their scopes in the same module as their Hono middleware, so importing `PAYMENTS_ENTITLEMENT_GRANT_SCOPE` compiled `PithyHonoEnv`, which reached core's `capability.ts`, which named `ForwardableEmailMessage` and `ExecutionContext` off the global scope. Four errors, none of them in the adopter's own code, and no way to silence them short of excluding the kit from typechecking.
  
  **`@pithy-sh/ledger`, `@pithy-sh/payments`, `@pithy-sh/support` and `@pithy-sh/testers` now declare their scopes in `src/http/scopes.ts`** — the constants, the `*_CONTROL_PLANE_SCOPES` list, and the `*AdminRoutes()` builder, which belong beside them so the scope a route demands and the scope a manifest advertises stay one constant. No name changes and no value changes; the import path does. `guards.ts` keeps the middleware and imports the names like anything else. `@pithy-sh/audit`, `@pithy-sh/auth`, `@pithy-sh/email` and `@pithy-sh/secrets` already imported nothing but types and are untouched.
  
  **`capability.ts` imports `ForwardableEmailMessage` and `ExecutionContext` by name**, and `@pithy-sh/core` declares `@cloudflare/workers-types` as a dependency rather than a devDependency. A type this file names is a type its consumers must be able to get.
  
  **`sha256Base64Url` and `verifyEd25519` copy before they hash and verify.** `crypto.subtle` takes a `BufferSource`, which excludes a view onto a `SharedArrayBuffer`; a bare `Uint8Array` does not. Workers types spell `BufferSource` loosely enough that the mismatch never surfaced in a Worker, so this read as a DOM-lib nuisance — it is not. A digest of memory another thread can write is a check that does not bind what it checked, and body binding is the whole reason `bodySha256` exists. The copies are a request body and sixty-four bytes.
  
  `tooling/browser-scopes` is the gate, and it is three programs. One compiles every control-plane scope the kit declares under the DOM lib with `types: []`. One compiles the token primitives and the capability contract the same way, because the first program stopped reaching them the moment the scopes moved — a gate that passes whether or not the thing it proves is true is worth less than no gate. A test holds the fixture to every declared scope and holds each scope's home module to type-only imports, so the declaration cannot drift back in beside the middleware that reads it.

- [`18ca8f6`](https://github.com/pithy-sh/pithy/commit/18ca8f6a6636374e8aaabc12e25fd3de9d2c8716) Thanks [@kingmesal](https://github.com/kingmesal)! - Load Paddle.js, and read every price from Paddle for the visitor looking at it.
  
  The Paddle rail shipped a complete server and a client that could only redirect. Nothing in the kit loaded Paddle.js, so the projection's `clientToken` had no reader and the half of the rail that was the argument for choosing it did not exist.
  
  `src/client/paddle.ts` is that half. `loadPaddle` initializes Paddle.js once per page from `paymentsConfig.paddle`, with `Environment.set` matching the environment you declared and never guessed — and a second call naming a different account is refused rather than re-pointing an initialized Paddle at another one. A load that produced nothing is not remembered, so a retry is a real retry. `initializePaddle` swallows an initialization error into a `console.warn` and resolves anyway, so the loader checks the flag Paddle.js sets itself; without that a bad token reads as a working Paddle whose every call quietly does nothing.
  
  `usePricePreview` is the pricing half, beside `useCheckout` and `useSubscription`, with a `pricing.tsx` template that renders it. **No screen this kit ships contains a price string, and a test over the template tree holds it to that.**
  
  Measured against the live sandbox on a $5.00/month price, because "localized" is a claim that has to be checked rather than repeated:
  
  - **Currency is not localized without `unit_price_overrides`.** A preview from a British or German address on a USD price comes back in dollars. Currency is catalog data. What localizes without it is tax and formatting, which is real, and is not the same claim.
  - **The tax convention differs by country and it is not formatting.** New York pays $5.44 on a $5.00 subtotal; the UK pays $5.00 on a $4.17 subtotal; Germany $5.00 on $4.20. One string cannot mean "before tax" in Denver and "including VAT" in Berlin, so `priceSummary` returns the figure to show and the sentence that makes it true, derived from the numbers Paddle returned rather than from a country table.
  - **United States tax resolves at the postal code.** 15% in Chicago, 8.875% in New York, 0% in Oregon — and 0% for the country with no code at all, which quotes $5.00 to a buyer whose card is charged $5.44. A quote with no postal code is marked `estimated` and says tax is settled at checkout rather than implying there is none.
  - **Zero-decimal currencies are whole units.** ¥725 is `725`. Nothing here formats a raw amount; `formattedTotals` is Paddle's own rendering and already right.
  
  The in-flight state is `preview: null, loading: true` — a screen holds the space. The failed state is `preview: null` with a renderable failure and **no fallback figure**, because a number written into a template is wrong in every country whose convention differs from the one it was written in, and wrong silently.
  
  Every response is narrowed by a hand-written guard before a screen can reach a field of it: Paddle's answer crosses a trust boundary, and half a price is worse than none. The only credential in the browser is the publishable client token, and a sweep over `src/client/` gates that rather than a comment claiming it.

- [`2ad6948`](https://github.com/pithy-sh/pithy/commit/2ad69483ffe68d1afaadb16785eec6aa8e3a597a) Thanks [@kingmesal](https://github.com/kingmesal)! - Paddle checkout opens over your page, or inside it.
  
  `POST /payments/checkout` has answered a Paddle handoff since the rail landed, and nothing opened it. Now
  `openPaddleCheckout` and the `usePaddleCheckout` hook do, in both display modes, from the transaction the
  server minted. The scaffolded paywall and pricing screens render their container from the handoff, so
  switching `paddle.checkout` between `overlay` and `inline` needs no edit to a scaffolded file.
  
  `config.paddle.successUrl` said of itself that it was "used as `settings.successUrl` for Paddle.js". It
  was not passed anywhere. It now travels on the handoff and reaches Paddle, so a buyer who pays lands on
  your return page in every mode — and it comes from config rather than the request, like every other return
  URL here.
  
  **A correction to the rail's security note, measured against the live sandbox.** `Paddle.Checkout.open`
  accepts `customData` beside a `transactionId` and **overwrites** the `custom_data` your server wrote when
  it created that transaction — same id, `origin` still `api`, owner now whoever the page said. Creating the
  transaction server-side does not protect the ownership stamp; only the MAC does, and it always did. Both
  forgeries are recorded from real paid sandbox transactions in
  `src/rails/paddle/fixtures/browserForged.ts` and gated on.

- [`add3283`](https://github.com/pithy-sh/pithy/commit/add3283159d54341c627a697780660380dd533e3) Thanks [@kingmesal](https://github.com/kingmesal)! - One list of the rails that sell in a browser, and every screen reads it.
  
  A Paddle-only project scaffolded a subscription screen with no way to reach a billing portal. The gate said `rails.stripe || rails.lemonSqueezy`, and the server minted Paddle portal sessions the whole time. It was the third hand-written copy of the same list, added under a comment describing the second one.
  
  `PAYMENTS_HOSTED_RAILS` is now the list, exported from `@pithy-sh/payments/src/client/api` for the browser and `src/data/rail.ts` for the Worker. The subscription screen, the paywall, `/checkout` and `/portal` all read it. **A template that imports it keeps up with a rail added after it was copied**; three names typed into a file freeze on the day they are typed, which is the whole of this defect.
  
  **One name, not two.** "Sells in a browser" and "mints a portal we can link to" are the same set, and not by coincidence: `CheckoutRail` declares `createCheckoutSession` and `createPortalSession` together, so a rail cannot have one without the other. `providers.test.ts` builds every rail in the enum and compares the list against the ones that actually satisfy `isCheckoutRail` — so the day a rail sells without a portal, the interface splits, that comparison goes red, and a second name arrives with a failing test rather than a judgment call.
  
  **A second defect of the same shape, found and fixed.** `isPurchaseView` narrowed `rail` against a runtime set that Paddle had never been added to, so every Paddle purchase the routes returned read as unreadable in a browser. The union's *type* had a drift guard; the set the guard actually compares against had none. It does now, and it asserts through the exported behavior rather than the private array: every rail in `PAYMENTS_RAILS`, one at a time, must survive the guard.
  
  The subscription screen takes its rails as a prop and is rendered against one project shape at a time, the way `SignInScreen` already was — a Paddle-only project, an Apple-and-Google-only project, a project with nothing on. And a sweep over the scaffolded screens refuses a set of hosted rails written out by hand: naming one rail is a screen about that rail, and `pricing.tsx` is Paddle's for a real reason. Naming two is a list somebody typed from memory.

- [`8ba0ad0`](https://github.com/pithy-sh/pithy/commit/8ba0ad022abdecc9544e07461f2d427b9c4d3e85) Thanks [@kingmesal](https://github.com/kingmesal)! - Quote a signed-in customer from the address they are charged from.
  
  A customer is charged from their billing address. Paddle settles tax on the transaction's address, not on where the browser happened to be — and the pricing screen passed neither `address` nor `customerId`, so a returning customer read an IP-derived estimate while the authoritative answer sat on file at Paddle. In the United States that gap reaches 15%.
  
  `@pithy-sh/payments/src/pricing/location` is now the one resolver. `resolvePriceLocation` takes what a caller knows about a visitor and picks the best source available — a Paddle customer, then a billing address, then the IP — and says which one it picked. `priceQueryFor` builds the request from it. `quoteIsEstimated` decides the label, from two facts rather than one: an unresolved tax, and a provisional location. Deriving that label from the postal code alone was right by accident, because Paddle resolves no postal code from an IP; an accident is not a rule.
  
  The quoted figure and the charged figure now resolve location from the same row. `GET /payments/pricing` carries `quotedFrom` — the caller's own store customer, read through the same `accountFor` that `POST /payments/checkout` hands the rail as `customer_id`. A workers test quotes, buys, and compares the two.
  
  The anonymous path is unchanged. A stranger is quoted from their IP, labeled `Estimated.`, and no round trip is made for a session that does not exist. A signed-in visitor's price refines once their customer resolves — the recalculation every checkout on the web does, promised in advance by the label rather than sprung at the card form.
  
  Two gates ship with it, both stated as what must be true of the template tree rather than as a list of today's screens. No scaffolded screen may contain a money-shaped literal. Any screen that quotes must route both its query and its label through the resolver.

- [`5d5b7a3`](https://github.com/pithy-sh/pithy/commit/5d5b7a329219729cbcdddcb4b62bc6a29ebb2846) Thanks [@kingmesal](https://github.com/kingmesal)! - One producer of the same-origin request, and a gate that fails when a second appears.
  
  `call()` in `src/client/api.ts` knew how a browser program asks this Worker a question — the base-path default, `credentials: "include"`, and the three ways an answer can fail to be one. It was not exported, so `src/pricing/visitor.ts` wrote a second fetch that agreed with it by hand. This kit's four recurring defects are all that shape: a rule at a call site instead of at the thing being called. The second producer is the cheap one to add and the one that drifts.
  
  It is now `callPayments`, exported, and the pricing read routes through it. `PriceVisitorFetch` is gone with the fetch it described; `PriceVisitorOptions` is an alias of `PaymentsClientOptions`, so a scaffolded screen needs no edit.
  
  `src/client/sameOrigin.test.ts` is the gate, and neither of its permitted sets is derived from the code it polices. `fetch(` may appear only in the five rail transports named in a frozen list, each carrying the sentence that says it is an outbound call to a store's own host. `credentials: "include"` may appear in one module, named in a frozen list of one. A third list holds every browser module's imports, which is how the primitive stays free of Zod: `api.ts` imports nothing, and a specifier not written down is refused whatever it is.
  
  A planted second producer fails both rules. The comment stripper the cookie-mode rule reads through is itself under test, because a bug in it would disarm the gate in silence.

- [#418](https://github.com/pithy-sh/pithy/pull/418) [`2ea39d9`](https://github.com/pithy-sh/pithy/commit/2ea39d946f458d78a25fa54f47584cd98a982dfc) Thanks [@kingmesal](https://github.com/kingmesal)! - An entitlement is held by a subject, and a subject is not always a user.
  
  `pithy_payments_entitlements` was `UNIQUE (userId, entitlement)`, and every read of it asked who a person is. That is right for a consumer app and wrong for every business that sells to companies: the organization signs, the organization is invoiced, and everybody in it holds what it bought. Modeling that on a user-keyed table meant granting to every member — a fan-out that drifts the moment somebody joins — or granting to the owner, which makes the plan theirs and shows an invited colleague `Free` while their employer pays for Team.
  
  So the holder is a pair. `subjectType` is a closed enum, `user` or `organization`; `subjectId` is its id. Both halves travel together in every row, every comparison and every provider reference, because nothing in the kit keeps an organization id from equalling some user's id — a check that read one half would let one hold the other's subscription. `pithy_payments_purchases` and `pithy_payments_provider_accounts` move with the entitlements table, so a webhook resolving to an organization writes an organization everywhere and never half of one.
  
  **`billingSubject` is required, with no default.** One answer per project: a codebase that could grant to a person on one route and a company on the next is one where the two eventually disagree about who is entitled, and the disagreement arrives as somebody refused something they paid for. It is not defaulted because it decides what a stored row means, and a project that meant `organization` and never saw the question finds out when it has subscriptions. `pithy add payments` asks; a `--json` run that does not say is refused, naming the flag.
  
  **The capability never learns what an organization is.** It has no members table and no business acquiring one. Under organization billing it asks the adopter *which subject is this caller acting for*, through a `resolveSubject` function on `payments()`, and the adopter answers from its own session. Unanswered is unentitled — a read holds nothing and a write raises `payments/subject_unresolved`. There is no fallback to the authenticated user anywhere.
  
  The spelling is `organization`, with a z. It is the stored token in a column and a UNIQUE index, and it has to match Better Auth's `organization()` plugin — the only realistic way an adopter has organizations at all — whose `activeOrganizationId` is what a resolver reads on the line above.
  
  A denial now says *who* it was for. `payments resolved []` used to be the whole sentence, and it meant two different things — a company that has bought nothing, and a caller acting for no company at all, which is the ordinary state of somebody signed in with no organization selected. Those want opposite fixes. The resolver seam gained an optional `holder()` reporting a display label and a tenant, and the denial's audit row now carries that tenant, so a trail answers "which of our customers is hitting the paywall" — `actorId` never could, because one person acts in two organizations. It is deliberately not the holder itself: a label is prose and a tenant is an audit dimension, so there is nothing there for a gate to compare a caller against, and a test pins that the gate's decision is identical for every holder including none.
  
  Three consequences worth stating rather than discovering. `resolveSubject` is a function, so it cannot cross the `JSON.stringify` into `PAYMENTS_CONFIG`: the reconcile and Paddle sweep Workflows always run with no resolver, and read every subject off a stored row. `@pithy-sh/ledger` is a per-user model, so a catalog that credits a balance is refused at composition under organization billing rather than at the purchase: an account is `(userId, currency)` and every route the ledger serves reads a user id, so a company's credit has nowhere to land that anything would read. A user's ledger account stays exactly what it was, their user id. And `@pithy-sh/support` resolves a person from an email address with no request to ask the seam, so its billing panel covers individually-billed purchases only and now says so on the wire instead of returning an empty list.
  
  The migration is amended in place rather than chained, and it carries nothing across: nothing is published and no database holds a payments row. `pithy payments reconcile --user <id>` becomes `--subject user:<id>` — an id on its own is refused, because it names whichever holder happens to carry it.

- [#423](https://github.com/pithy-sh/pithy/pull/423) [`410c4c0`](https://github.com/pithy-sh/pithy/commit/410c4c00b8ba6bd2223bef40c25f5871aad2adb0) Thanks [@kingmesal](https://github.com/kingmesal)! - The quote path ships as a browser build, so two surfaces stop reimplementing it. `dist/paddle-prices.iife.js`
  is one classic script a static site loads: it reads its Paddle account and its plan-to-price mapping off
  its own `<script data-paddle-*>` tag, and writes each formatted total — and the tax sentence that makes
  it true — into the page's `[data-price-plan]` and `[data-price-note]` slots.
  
  It goes through `readPricePreview` like every other reader here, which is the point of it. `[#416](https://github.com/pithy-sh/pithy/issues/416)` was the
  marketing site's hand-written copy of this mechanism being right for months while this package's reviewed
  copy was wrong, and nothing ran both. Now one thing runs, and its test loads the built artifact in a DOM
  and answers it a recorded `{ data, meta }` envelope — against the built file, because the built file is
  what a site loads.
  
  An unconfigured tag quotes nothing rather than quoting wrong. A missing environment, a token that does
  not match it, a `REPLACE_WITH_…` placeholder in any one id: all refused before Paddle is fetched at all,
  with every slot still holding the sentence the page shipped with. The rail is named on the tag and in the
  artifact, never in the markup, so a pricing page's slots outlive the choice of provider — and
  `data-paddle-paint="off"` hands the same `PaymentsResult` to a page that keeps its own cache or its own
  formatting.
  
  `previewPrices` also answers a refusal where it previously threw: Paddle.js validates a query
  synchronously, so one it rejects outright threw past the handler pair and out of the function, which was
  an unhandled rejection on the page in place of a `PaymentsFailure`.

- [`0133b53`](https://github.com/pithy-sh/pithy/commit/0133b53ccec0eb03664bb3ff289a19f4c716d33c) Thanks [@kingmesal](https://github.com/kingmesal)! - The manifest says what a project bills, so a management client can write a grant.
  
  A route says where to call and which scope to hold. It never said what to **send**. `POST {base}/entitlements/grant` names the holder and never assumes it, and whether a project's holders are people or organizations is `PaymentsConfig.billingSubject` — required, with no default. A client could not read it, so it could only guess, and against a project billing the other kind the guess is refused. The dashboard's Users record refuses both entitlement acts for exactly that reason, and no scope and no plan opened it.
  
  A capability now states **configured facts** on its own manifest entry: `configKeys` is the closed vocabulary, `config` is what this deployment resolved each one to. Read them with `namedConfigValues(entry)` from `@pithy-sh/core`, which drops a fact nothing declares — so a client of an older build renders what it knows and nothing for the rest. Payments states one, `billingSubject`, with its choices read off `PaymentsSubjectType`.
  
  A fact is not a health number, and the two are easy to confuse because they sit side by side. A number is per caller, is produced, may be `unavailable`, and is rendered. A fact is the same for every caller, is read off resolved config at assembly, cannot fail, and is **respected** — it goes into the next request rather than onto a rail. `defineManifestConfig` is the only constructor: scalars only, a value nothing declares is refused, and a value outside its own `choices` never gets built, so a capability cannot put its provider credentials on a discovery read. A fact whose values are not enumerable writes `choices: null`; an empty list is refused at the declaration, because nothing could satisfy it and the refusal would name no permitted value at all.
  
  Both fields are defaulted rather than required. A Worker deployed before them sends neither, and its manifest still parses whole.

- [#425](https://github.com/pithy-sh/pithy/pull/425) [`e2d44de`](https://github.com/pithy-sh/pithy/commit/e2d44de19662c9e0e20d9c8fccc911c8bb7394e9) Thanks [@kingmesal](https://github.com/kingmesal)! - The shared quote resolves a location, carries its currency, and caches where you tell it to.
  
  `quotePlans` shipped in `[#421](https://github.com/pithy-sh/pithy/issues/421)` with one consumer, and the marketing site is not a demanding one: it quotes anonymous visitors and formats nothing itself. So the core it shares dropped two things the dashboard needs, and both were already present one layer down.
  
  **It resolves a location now.** `quotePlans(setup, plans, { query })` takes the location half of a `PricePreview` request — `customerId`, `address`, `customerIpAddress`, `currencyCode`, `discountId` — and merges it into the query it builds. A quote has to resolve from the same Paddle row the charge will: without a `customerId`, a signed-in customer with an address on file was quoted from whatever network they happened to be on, and `priceSummary` marked the figure `estimated` because no postal code resolved. A hedged number that differs from the card charge is the exact defect that module exists to avoid.
  
  **`PaddlePlanQuote` carries the currency.** `headline` is formatted by Paddle, so a screen rendering it needs nothing else; a caller formatting the figure itself had `preview.currencyCode` held one layer down and dropped, and `PriceSummary` has no currency either. It is `preview.currencyCode`, verbatim.
  
  **A quote can be cached, and nothing about how is decided here.** Pass `cache: { key, store, ttlMs }` — a namespace, a store you name, and a lifetime you state. There is no default store, because a quote resolved from a `customerId` is one customer's price and `sessionStorage` and `localStorage` are the same interface with very different promises about a shared machine. There is no default lifetime, because Paddle's figures move — one recorded Japanese price came back ¥797 then ¥798 minutes apart — and a cached figure is a figure nobody re-checked. Two of the three parts warns to the console, names what is missing, and quotes from the network; a broken cache never fails a quote. A write clears that cache's own expired entries as it passes, because nothing reads a departed customer's key again — without it a dashboard on a shared machine keeps one entry per person who ever signed in until the quota fills and every write starts failing silently. The question is inside the entry's key, so one visitor cannot be handed another's answer and a sandbox answer cannot survive into production. A hit skips the Paddle.js load, which is the part a visitor waits for.
  
  The browser build carries all of it, because one artifact serves the marketing site and a signed-in dashboard both: `data-paddle-customer`, and `data-paddle-cache` with `data-paddle-cache-store="local|session"` and `data-paddle-cache-ttl` in seconds. A `data-paddle-customer` that is not a `ctm_…` is dropped rather than refused — the opposite call to a placeholder price id, which still takes the whole tag down, because a wrong price is unrecoverable while a missing customer costs a visitor the estimate every anonymous visitor already sees.
  
  The browser-import allowlist covers the four modules the artifact is built from. `paddlePrices.ts`, `paddlePricesTag.ts` and the iife entry compiled into an adopter's bundle without being on it.

- [`3fce764`](https://github.com/pithy-sh/pithy/commit/3fce7645c95bf52edfe2f7ca0b048acb9d155207) Thanks [@kingmesal](https://github.com/kingmesal)! - Ask for prices in whole units, and let the kit be the one that gets it right.
  
  `[#421](https://github.com/pithy-sh/pithy/issues/421)` shared the quote so two surfaces would stop reimplementing it. They then reimplemented the *formatting*: `pithy-sh/dashboard`'s `withoutZeroFraction` in `apps/board/src/billing/quote.tsx` and `pithy-sh/marketing`'s `trimZeroFraction` in `raw-content/src/static/js/prices.js` are `total.replace(/([.,])00(?=\D*$)/, "")`, byte for byte, in two repositories. **Both can now be deleted.** `wholeUnits: true` on `quotePlans` — or `data-paddle-whole-units="on"` on the script tag — replaces them, and the marketing file's own comment saying this belongs upstream can go with them.
  
  **Opt-in, never a default.** Only an all-zero fraction ever goes, so a seller pricing at `$6.99` is unaffected either way — but which figures a page advertises is a pricing decision and the kit does not make it for anybody. Not asking, asking for `false`, and mistyping the attribute all leave every figure exactly as Paddle rendered it, on every recorded fixture, asserted.
  
  **The decision is arithmetic, and only this package holds the number.** Paddle sends each figure twice — minor units for comparing, rendered for showing — so $6.00 is `600` and the fraction is zero when `amount % 10 ** places === 0`. No parsing, no locale, no guess, and *is the trailing `000` in `$1,000` a fraction or a thousands group?* is never asked, because the answer is settled before the string is touched. Neither adopter could do that: the dashboard sees only `headline` and the marketing site only what the tag painted, and `totals` never leaves this package.
  
  **The two copies were also wrong, in ways a regex over a formatted string cannot be fixed out of.** A three-decimal currency's whole-number price is `KD 6.000`, which a two-zero pattern never matches. An Arabic-Indic price is `<U+200F>٦٫٠٠٠ د.ك.<U+200F>` — a separator that is not a comma, digits that are not `0` — which it never matches either. That second one does not corrupt anything; it silently does nothing, which is the failure nobody sees. Both are trimmed now, and the fixtures are generated from `Intl.NumberFormat` rather than pasted, so a reviewer can regenerate any row.
  
  **The removal never asks which character the separator is.** It is a property of the locale, not the currency — `de-DE` renders EUR as `6,00 €` and `en-IE` renders it as `€6.00` — and the browser cannot answer either, because `Intl.NumberFormat(undefined, …)` answers for the *visitor's* locale while the string came from Paddle. So the fraction is found positionally: a trailing run of digits in any script, one non-digit before it, and a digit before that. Symbols, spacing and bidi marks after the run are carried through. A run preceded by another digit is a thousands group and is left alone, which is what keeps `$1,000`, `1.000 €` and Spanish's ungrouped `1000 €` intact.
  
  Only the headline. A tax sentence names a rate applied to a base rather than a price anybody set, so trimming it would put `$0.44` and `$1` in the same column.
  
  `paddle.ts`'s "never format a price yourself" paragraph and `docs/paddle.md`'s "formatting stays with the page" both said, in effect, *write your own trim* — and two pages did. Both are amended and dated rather than deleted.

- [`829ead9`](https://github.com/pithy-sh/pithy/commit/829ead903f8b41574f3581d659761e88a2d56d9a) Thanks [@kingmesal](https://github.com/kingmesal)! - A subscriber can change, end, or be refunded their plan.
  
  `payments` could take a first payment and nothing after it. A subscription could be started and then
  only watched: no upgrade, no downgrade, no cancellation, no refund, and no way to ask what any of
  those would cost before committing to one. Every adopter who needed them wrote the rail calls
  themselves, against the one API the capability exists to keep them away from.
  
  `SubscriptionRail` is that seam, with `RefundRail` beside it as a separate contract — a store that
  settles refunds is not necessarily one that manages subscriptions, and folding them into one
  interface would make every implementer claim both. Paddle implements both. Six routes are mounted
  under the capability's own base path: read the standing, preview a change, commit one, cancel, keep
  a canceled plan, and refund.
  
  **A quote is three parts, because a deferred downgrade has three**: what settles today, what lands
  on the next invoice and when, and what the subscription pays after that. `SubscriptionSettlement` is
  a discriminated union of `charge`, `credit` and `nothing`, because a credit and a charge are the
  same digits and the opposite meaning, and a screen that renders a bare number gets to be wrong in
  one direction without knowing it.
  
  **Every quoted figure carries the string to print it with.** `QuotedMoney.rendered` is required, not
  optional, so a caller cannot reach for the integer and format it themselves. `renderMoney` places
  the decimal lexically rather than by division, and takes the exponent from ISO 4217's
  `minorUnitDigits` rather than from `Intl` — those disagree. `Intl` carries CLDR *display* digits,
  which round HUF and COP to whole units, and Paddle sells in both: `6582` HUF renders as `HUF 66`
  through `Intl` and `HUF 65.82` through the denomination. A store's own formatted total is used where
  the store provides one; `pricingPreview.preview` is the only Paddle endpoint that returns
  `formatted_totals`, so the rest are rendered here.
  
  `PaymentsSubscriptionChangeRefusedError` (409) is the refusal a store gives when a change cannot be
  made — a plan already on that product, a subscription past its window. It is a stated outcome
  rather than a failed request, and it carries the Spanish string with it.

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

- [`4401508`](https://github.com/pithy-sh/pithy/commit/4401508eabc820067c288ef7d1b6b4afe28e1bdb) Thanks [@kingmesal](https://github.com/kingmesal)! - Let a screen say how its Paddle checkout looks.
  
  `openPaddleCheckout` and `usePaddleCheckout` take `theme`, `locale` and `variant`, and pass them to `Paddle.Checkout.open`. Paddle defaults the theme to `light`, so an app in dark mode has been opening a light card form over a dark page.
  
  **Nothing is inferred.** No `prefers-color-scheme`, no `matchMedia`, no sampled style. The machine's preference is not the app's theme, and an app with its own toggle would get a checkout contradicting the page it opened over. The screen knows; it passes what it rendered.
  
  **Omitted stays omitted.** A setting nobody passed is an absent key, never a key holding `undefined` — these sit over the account settings configured in the Paddle dashboard, and a caller who said nothing must not overrule a seller who did.
  
  Colors and fonts remain where Paddle keeps them: its own dashboard, under Checkout → Branded inline checkout. That is Paddle's product decision rather than a missing endpoint. `docs/paddle.md` now says so, with the reason.

- [#100](https://github.com/pithy-sh/pithy/pull/100) [`0bb29e2`](https://github.com/pithy-sh/pithy/commit/0bb29e26617e3003ea1229415b623e0bb658f205) Thanks [@kingmesal](https://github.com/kingmesal)! - Every resource, secret, and token Pithy provisions is now named for your project, so two projects in one Cloudflare account can never quietly share — or destroy — each other's data.

### Patch Changes

- [#133](https://github.com/pithy-sh/pithy/pull/133) [`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64) Thanks [@kingmesal](https://github.com/kingmesal)! - Give `signed-webhook` an implementation any sender can be verified with.
  
  `signed-webhook` has been a first-class verification strategy since the contract landed, but the only code behind it was the payments webhook guard — welded to a rail catalog, a D1 table and a dedup insert. An adopter declaring the strategy on their own route had the word and nothing to put behind it.
  
  `requireSignedWebhook` from `@pithy-sh/core/src/http/signedWebhook` is that implementation: `<header>: t=…,v1=…`, one hex HMAC-SHA256 per signature over `<timestamp>.<body>`. Stripe's format, because it is the one every other sender copied. The timestamp is inside the signed payload, so re-dating a captured delivery invalidates its own signature; the freshness window is checked in both directions; the comparison is `crypto.subtle.verify`, never `===`; every listed signature is tried, up to a cap, so a rotation on either side keeps verifying without buying an anonymous caller unbounded HMAC work. A refusal is `core/webhook_unverified` (401) with the failing step in `detail`, which the HTTP codec strips.
  
  Dedup stays the caller's. This proves a delivery is authentic and fresh, never that it is new — a handler that grants or charges needs its own uniqueness key.
  
  Payments' Stripe rail now composes the primitive through `checkSignedWebhook`, which reports rather than throws, and keeps `payments/verification_failed` and its own wording. The verifier no longer exists twice.

- [#140](https://github.com/pithy-sh/pithy/pull/140) [`bd6b339`](https://github.com/pithy-sh/pithy/commit/bd6b339d155ee5ec0746f42f5fb0e39d21a8f33d) Thanks [@kingmesal](https://github.com/kingmesal)! - Workflow and Durable Object logs are structured records now, not bare console lines — filterable by level and capability in Workers Logs, with errors carrying their full payload. New projects are scaffolded with a lint rule that keeps it that way, and you can turn it off.
  
  `logger.ts` has always said it: resolve the logger from the request context, never reach for `console`. Nothing enforced that, and nine calls had drifted into shipped runtime code — six of them in Workflow entrypoints, where there is no `c.var.log` to reach for and `console.log` is the shortest path to a line of output. Those six were the only observability a Workflow run had, and every one of them was an unstructured string: no level to filter on, no name to scope to a capability, no instance to correlate by, and a caught `PithyError` arriving as prose rather than lifted into the typed `error` field with its payload.
  
  `plugins/no-console.grit` is the gate, and `plugins/no-process-io.grit` is the same rule for `process.stdout` and `process.stderr` — the Node habit that reaches for a stream instead of a logger. Biome's own `suspicious/noConsole` matches the same code and is deliberately not used: its message is fixed and names no replacement, and a rule that only prohibits gets suppressed by the next person who needs a line of output. Both plugins match the member access rather than the call, so `items.forEach(console.log)` and `const sink = console.error` are caught alongside `console.log(x)`. Two files are exempt, and in both `console` *is* the implementation: `logger/local.ts` sinks to `console.error` and `logger/worker.ts` emits through `console.log`, which is how a record reaches Workers Logs at all.
  
  `bindWorkflowContext` is the Workflow peer of `bindRequestContext`. A run has no method or path; it has an instance id, and that is what anyone reading Workflows Logs searches by.
  
  `pithy init` scaffolds both plugins and both `biome.jsonc` entries into a new project, scoped to the Worker's own `.ts` source. Those files are yours — narrow them, widen them, or drop an entry and delete its plugin with it. Pithy ships the practice; the code is yours.
  
  `readCohort` and `resolveActivity` in `@pithy-sh/testers` take an optional `Logger`, so a degraded activity read is correlated to the request or the run that asked for it rather than surfacing as an orphaned line. Both default to the no-op logger, so no existing call changes.

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - One way to give a test a secret, in `@pithy-sh/secrets/src/test-utils/secretFixtures`.
  
  Until [#153](https://github.com/pithy-sh/pithy/issues/153) there was nothing to share, because nothing was needed. Dev resolved every secret from a plaintext binding whatever its registry said, so a test put `{"auth-session-secret": "x"}` on the worker env and the reader took it. Four capability packages learned that trick independently, and 139 tests used it. It was never a fixture: it was a product code path, bent — and [#153](https://github.com/pithy-sh/pithy/issues/153) removed it. Anyone writing a capability against this kit hit the same wall on the same day.
  
  **`seedSecrets(env, registry, values)` is the Workers-runtime answer.** It writes the real encrypted row: the same value envelope, the same AES-256-GCM envelope, the same master-key resolution, the same schema validation at the read. The code under test reads through `secretsStore` exactly as a deployed worker does, which is the point of running in workerd at all. It creates the secrets tables on first use, so a suite needs no migration step of its own, and it upserts, so a case that wants different credentials than its suite's default just seeds over them.
  
  **`stubSecrets(registry, values)` is the Node-runtime answer,** and the split is decided by the runtime rather than by taste. There is no D1 in a Node project and `SystemSecretsStore` needs one, so the resolved accessor is built in memory and installed at `configureSharedSecrets`'s `resolve` seam — a seam that exists to be replaced. A name the fixture omits stays *unresolved* rather than becoming `undefined`, so "declared but never provisioned" is expressible and reads as `secrets/not_found`.
  
  Both take the capability's own registry, and both hold a value to it: a `json` fixture is checked against the entry's schema before it is stored or resolved, so a fixture production would reject fails at the line that wrote it, naming the secret and never echoing the value.
  
  `devEncryptionKeys()` mints the `SECRETS_ENCRYPTION_KEYS` binding a seeding suite needs. It is a module of its own with no runtime imports, because a `vitest.workers.config.ts` is loaded through Node's own resolver and cannot follow this repository's extensionless specifiers — import anything heavier and the config stops loading before a single test runs.
  
  **What a package adopting this has to add.** `d1Databases: ["SECRETS"]` and a `SECRETS_ENCRYPTION_KEYS` binding on its Miniflare config, and the two entries on its `Cloudflare.Env` declaration. That is the same cost [#153](https://github.com/pithy-sh/pithy/issues/153) states for a deployed Worker, arriving in the test suite for the same reason: a `d1` secret has one home now, and tests read it from there.
  
  `turnstile`'s middleware doc no longer says the widget secret resolves from `.dev.vars` in local dev. It resolves from the row, everywhere.
  
  Nothing about any capability's behavior changes here. Everything about how its tests say "this secret has this value" does.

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

- [#277](https://github.com/pithy-sh/pithy/pull/277) [`656ef39`](https://github.com/pithy-sh/pithy/commit/656ef39ec81bcba09197ed02c0186f44b09fe502) Thanks [@kingmesal](https://github.com/kingmesal)! - A capability's schema is one migration, not a chain.
  
  Nothing here has been published — every package is `0.0.0`, `npm view @pithy-sh/core version` is a 404, and the one adopter recreates its dev database in two minutes. A chain buys exactly one thing: walking a database that already holds rows from an old shape to a new one. There is no such database, so the three `0002`s were steps from a shape that never ran to a shape that never shipped, each carrying a second `down` and a second test suite for a history nobody will replay.
  
  `audit`, `media` and `payments` now each carry their whole schema in one migration. The resulting schema is byte-identical to what the chain produced — `CREATE TABLE` text, column ordinals, every index and its column order, read back out of a real D1 before and after. Every assertion the deleted tests made is made against the merged migration, including the tenant column reading back as `null` when nobody states one, and each `down` is tested against a populated database rather than an empty one.
  
  `media`'s migration is parameterized rather than chained: it creates the dedup hash table in both record-store modes and the record table only for `recordStore: 'd1'`, which is what the second migration used to select. Its adopter extension columns are now `0002_extend`, matching what they were always documented as.
  
  `packages/cli/src/migrations/oneMigration.test.ts` states the rule as an invariant — every authored migration numbered `0001`, and no more migrations than a package declares databases — so `@pithy-sh/email`'s legitimate pair of `0001`s passes structurally rather than as a named exception. It skips any package that has been released, and goes quiet on its own the day the first version is cut. `CONTRIBUTING.md` §Migrations says why the rule is safe today and what replaces it after that.
  
  A dev database migrated before this lands has the old keys in its ledger. Recreate it, or `pithy migrate --rollback` first.

- [#314](https://github.com/pithy-sh/pithy/pull/314) [`5d2eae2`](https://github.com/pithy-sh/pithy/commit/5d2eae2d68a3f7cb03f0bbd9164a21bf1324b414) Thanks [@kingmesal](https://github.com/kingmesal)! - A webhook that fails its authenticity check, and a grant refused for an unknown key, each leave an audit row.
  
  Both were declared auditable and audited by nothing. `PaymentsAuditActions.webhookUnverified` existed with no producer, so the audited outcome of a webhook was *received* or nothing at all; and `POST /payments/entitlements/grant` refused a key outside the catalog and recorded silence.
  
  **Both are asymmetric in the wrong direction.** The successful webhook is recorded twice over — `webhook_received`, then the projection events — and the rejected one, which is the single payments event that is about an attacker rather than about a customer, was recorded zero times. The successful grant is recorded, and the refusal, which is the one that describes a caller behaving oddly, was not. One rejection is noise. A run of them against one endpoint is somebody probing a payment rail, or a credential scoped only to grant enumerating the entitlement vocabulary one key at a time — and that pattern is exactly what a trail is read for.
  
  Both emit through `safeEmit`, because by the time either runs the 401 or the 400 is already decided. An audit write that threw would hand the caller a different response for a failing store than for a healthy one, which is both an availability bug and a signal it should not have. A failing store is asserted in both tests.
  
  **Neither row carries anything the caller supplied verbatim.** The webhook row names the rail and the failing step, taken from our own error *code* rather than from a message a sender could influence. The grant row names the route and the submitted key — safe because `EntitlementKey` bounded it before the handler ran, and the only field that makes a run of refusals legible — and never the defined set, which is a separate disclosure behind `payments:catalog:read`.
  
  On whether one gate could state *every denied control-plane write is audited* rather than fixing two known sites: not from where the repo stands. `auditActions.test.ts` catches a declared code with no producer, which is how the webhook case was found; what neither it nor any static check can see is a refusal path that throws without emitting, because that is a property of control flow rather than of a symbol. Naming it would need either a lint rule over throw sites in `src/http/**` or a convention that refusals leave through one helper. Worth its own issue; it is not a line this change could have added.

- [`b6888af`](https://github.com/pithy-sh/pithy/commit/b6888af8edafb28e337ec36fdd0042024d1ccf50) Thanks [@kingmesal](https://github.com/kingmesal)! - The catalog check now guards the write, not the route.
  
  `POST {base}/entitlements/grant` refused a key this project does not define. `grantEntitlement` — the function that writes the row, exported from the package's public surface — refused nothing. So an adopter's own handler, a later route in this package, or the reconciliation workflow could write a comp for `pr`, the exact typo the check exists to catch, and nothing would say no.
  
  **This is a shape, not an incident.** Four defect classes in this kit have each had three or more producers — the unresolvable dependency range, the `.dev.vars` file mode, the symlink escape, publishing ignored files — every one because a rule lived at a call site instead of at the thing being called. This is that shape, closed on the first producer.
  
  **The split.** `writeEntitlement` asks nothing and is not exported. `grantEntitlement(d1, config, input, options?)` takes a `PaymentsConfig` it cannot be called without, consults `grantableEntitlements`, and throws `payments/entitlement_not_in_catalog` before any row exists. The handler no longer decides; it catches the refusal and records it, which is the only job an edge should have here.
  
  **The escape hatch travels.** The check reads `grantableEntitlements`, so `manualEntitlements` — the keys an adopter comps but does not sell — still grants. A project that declares nothing and sells nothing refuses every grant, which is correct: there is no vocabulary to grant in.
  
  **Revoke stays unchecked, and its signature says so.** `revokeEntitlement` takes no config and must never grow one, or dropping a product from the catalog would be irreversible for every account still holding its key.
  
  **The gate.** Two invariants, both derived from the tree rather than from a roster of today's callers: every module that writes `pithy_payments_entitlements` either consults the grantable set or writes the hold off, and the manual module exports nothing that sets the hold without a catalog. A new producer fails the build without anybody remembering this change.
  
  Callers of `grantEntitlement` pass the config as the second argument. `revokeEntitlement` is unchanged.

- [`550252e`](https://github.com/pithy-sh/pithy/commit/550252e8304bc1f9a6bf94d440c50f8a6b974616) Thanks [@kingmesal](https://github.com/kingmesal)! - State what a projection may publish, instead of listing what it may not.
  
  Four surfaces that cross a trust boundary were guarded by lists of strings that must not appear in the response — a ciphertext, a snapshot marker, `payload`, `s3cret`, a handful of credential shapes. A negative list is complete only against the values somebody thought of, and a projection widens by gaining a *field*, which is the one event no value list can observe.
  
  `unpublishedIn` from `@pithy-sh/core/src/projection/published` is the invariant in its positive form: every leaf in the document must be a fact the surface publishes, and every key must be one written out by hand in the test. Both halves, because either alone lets the mistake through — `true`, `false` and `null` are in every JSON document's vocabulary, so only the key half can police a new boolean, and only the leaf half can catch a forbidden value arriving under a name nobody predicted. A value JSON cannot express is refused rather than skipped: a fallthrough returning "nothing to see" for a whole type is the defect this replaces.
  
  Applied to the secrets status read and rotation history, the payments client projection, and the two management row projections. The payments catalog read, which had the first version of this sweep inline, now calls the primitive rather than keeping a fifth copy of a walker whose first draft was blind to booleans and nulls.
  
  The permitted key set is a literal at every call site, never `Object.keys(Schema.shape)`. A gate that reads its own subject cannot fail when the subject changes.

- [#314](https://github.com/pithy-sh/pithy/pull/314) [`5d2eae2`](https://github.com/pithy-sh/pithy/commit/5d2eae2d68a3f7cb03f0bbd9164a21bf1324b414) Thanks [@kingmesal](https://github.com/kingmesal)! - The payments Routes table lists every route the capability registers, and a test holds it there.
  
  It was missing the four management reads, and then the catalog read, so the one table a person reads to find out whether this capability can answer their question said the answer was no. A management client discovers routes from the manifest; nobody chooses a capability from a manifest.
  
  The gap had already cost something once. The fifth management read deliberately withheld its row, because one row in a table missing four peers reads as completeness — so the table was wrong about five routes, and the next person would have faced the same choice.
  
  So the fix is the gate rather than the paragraph: `routeContract.test.ts` parses the table and compares it against the real registrations **in both directions**. A route with no row is the omission that happened; a row with no route is a table describing a surface that was removed, which is the same lie told the other way round. Every control-plane row now names the scope its guard demands, and a scope with no row named against it fails too.

- [#310](https://github.com/pithy-sh/pithy/pull/310) [`eaf5919`](https://github.com/pithy-sh/pithy/commit/eaf5919969f95e309146de385ba525829b488510) Thanks [@kingmesal](https://github.com/kingmesal)! - The catalog shape gate was blind to two JSON types, and read its own subject.
  
  `GET {base}/admin/catalog` is policed by an invariant rather than a list of banned field names: *nothing but the published facts can cross it, whatever a field is called.* The assertion did not hold that, in two independent ways.
  
  **It swept strings and numbers and returned nothing for everything else.** Booleans and nulls were never compared against the published set at all — a whole JSON type exempted by a fallthrough. The sweep now covers every leaf, and the branch it cannot name throws instead of returning nothing, because returning nothing *was* the defect.
  
  **And the permitted key set was `Object.keys(PaymentsAdminCatalogProduct.shape)`.** The gate read the schema it exists to police, so adding a field to the schema and to `adminCatalogView` in one edit widened the gate by the same edit. `{ apple: true, google: true, stripe: false }` — the shape a "which stores is this product on" field would take — crossed with `crossed: []`, `undeclared: []`, and the test passed. So did `clawback: true`. Nothing forbidden in `PaymentsConfig` happens to be a boolean today, which is what kept it from being a live leak rather than what made it safe. The seven permitted keys are now written out in the test, and a second assertion holds the schema to that list, so a widening fails on the schema edit before a view exists to fill the field.
  
  Both halves are needed and neither is redundant: `true`, `false` and `null` are in every JSON document's vocabulary, so the value half can never police a boolean on its own, and the key half is what does.
  
  **Two docs stated the opposite of the behavior.** `EntitlementGrantRequest.entitlement` still told an integrator a key outside the catalog was fine; it has been a 400 since the check landed. And `entitlement/manual.ts` named the route in the same sentence as the two shapes that "both work" — still true of `grantEntitlement`, which takes any key it is handed, and no longer true of `POST {base}/entitlements/grant`, which does not. The distinction is now the doc: the function is the mechanism, the route is the gate, and `manualEntitlements` is how an adopter declares the keys they comp but do not sell.

- [`d1da051`](https://github.com/pithy-sh/pithy/commit/d1da051579e1dd5123d82acc9ff7447649f72990) Thanks [@kingmesal](https://github.com/kingmesal)! - A reconcile pass now leaves a queryable record of itself.
  
  `pithy payments reconcile` ran, repaired, and left nothing behind but a log line. *"Has reconciliation been running?"* had no answer except reading Workers Logs, and *"what did it fix last month"* had none at all — so an adopter could not tell a healthy integration from one whose cron had stopped firing, because a silent nightly job and a job that is not running look the same from outside.
  
  That matters more here than it would elsewhere. **Reconciliation is the compensating control for a delivery mechanism that is known to fail.** When a webhook goes missing, an adopter's entitlement state silently diverges from what a customer paid: somebody paid and is not unlocked, or canceled and still is. The pass that repaired it is the proof that happened, and it was the least observable thing the capability produced.
  
  **`pithy_payments_reconcile_runs`** — a fifth table, folded into `0001_purchases` because nothing is published yet. One row per pass: started, finished, store environment, the rail it was narrowed to (null for the scheduled every-rail pass), and the tally — pages, scanned, unchanged, drifted, superseded, skipped, failed — plus `truncated` and `dryRun`. Counts, timestamps and enums; there is no column a store's response could be written into, which is a stronger control than never selecting one.
  
  **A pass that found nothing is stored.** That is the load-bearing half: only storing the exceptional passes makes an empty table mean either "healthy" or "the cron stopped", and telling those apart is the point.
  
  **The audit trail is not duplicated.** Repairs stay there, once, and every `payments/purchase_reconciled` event now carries the run's id as `runId`. The run holds the tally the events cannot reconstruct — nothing in them says where one pass ended and the next began — and points at them rather than copying them.
  
  **`GET {base}/admin/reconcile-runs`**, paged newest first, filterable by rail and environment, behind **`payments:reconcile:read`** — its own scope, granted separately, because a run names no account, no transaction and no amount. A health monitor can hold exactly this without acquiring the purchase log; `scopeCovers` matches exactly, so neither confers the other. Declared in `adminRoutes`, in the README's Routes table, and in the disclosure map beside the tables.
  
  **Retention is ninety days**, pruned by the writer on every pass rather than by a second scheduled job — the only thing that could stop pruning is the thing that has also stopped writing.
  
  The disclosure gate is a **positive invariant**: every key in the response is one of the fifteen written out in the test, and every leaf is a fact the run itself recorded. Not a list of forbidden strings — the field that leaks is the one nobody thought to forbid.
  
  `ReconcileReport` gains `runId`. Callers reading the report by field are unaffected.

- [`704f8fa`](https://github.com/pithy-sh/pithy/commit/704f8faf6e94aafe115df7d74ac34b1f868b211f) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy upgrade` counted bindings it had not written, and `pithy doctor` was right to disagree.
  
  Run in sequence, seconds apart, against one tree: `upgrade` said `payments: added 3 bindings` and `git diff apps/board/wrangler.jsonc` showed none of them. `doctor` still reported `PAYMENTS_RECONCILE (workflow) missing from wrangler.jsonc`. Two commands of one CLI disagreeing about a file one of them had just edited, with the failing direction the dangerous one: `upgrade` says done, so a reasonable person deploys a Worker whose reconciliation Workflow has no binding, and finds out at runtime.
  
  Two causes, both fixed at the thing rather than the call site.
  
  **Six capabilities derived their Workflow bindings with `Object.values`, and the job is the map key.** `payments`, `storage`, `support`, `vector`, `testers` and `media` each carried the same four lines, and `createBackend` carried them a seventh time. Dropping `job` and `className` is not cosmetic: the CLI composes a `workflows` entry's deployed name from the job and its `class_name` from the class, refuses to write a partial one because wrangler rejects it, and had no way to say so. `workflowBindings` in `@pithy-sh/core/src/workflow/bindings` is now the one derivation, `Object.entries` where it belongs, and every producer routes through it.
  
  **And the report came from the plan.** `applyBindings` recorded what it *intended* the moment it touched a capability. `appendBinding` now returns what happened — written, present, unsupported, or skipped with a reason — and `upgrade` reports off that. A binding it could not write gets a line of its own, named:
  
  ```
  payments: PAYMENTS_RECONCILE (workflow) not written for dev — PAYMENTS_RECONCILE declares no job.
  ```
  
  The gate that should have caught this was green and structurally unable to fail: it checked workflow bindings for `job` and `className` over `requiredBindings.filter((b) => !b.optional)`, and every affected binding was optional. `optional` answers whether the app may boot without the binding. It says nothing about whether the entry is derivable offline, which is the question that gate asks. It now asks it of every workflow binding, and a sweep over the shipped manifests holds `upgrade`'s report to the file it wrote and to the plan `doctor` reads afterwards.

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

- [`1cf67d1`](https://github.com/pithy-sh/pithy/commit/1cf67d1a8f6e94be70643d6e3c4779eb0913612c) Thanks [@kingmesal](https://github.com/kingmesal)! - A key is not a field, and four capabilities could not go red.
  
  **Degrading a record key merges it.** `needs` is keyed by issuer, and [#324](https://github.com/pithy-sh/pithy/issues/324) gave the key the field's rule — `SecretIssuer.catch("other")`. On a field that rewrite is a rename and costs nothing; on a key it is a silent merge. Keyed that way, `{ vercel: ["deployments:write"], netlify: ["sites:write"] }` parsed to `{ other: ["sites:write"] }`: vercel's requirement gone, the parse successful, nothing anywhere reporting it. Requirements lost without a word are worse than a manifest that refuses to parse, because a refusal is visible. The key now keeps the name it was written with, held to the shape of a name, and a client that only knows the closed set narrows it with `SecretIssuer.safeParse` where it renders — the same answer it used to be handed, with the scopes still beside it and a second unknown issuer still a second entry.
  
  **The gate that filtered itself green was replaced in three capabilities by no gate in four.** Payments, storage, media and turnstile had no manifest↔registry test at all, and `@pithy-sh/secrets` had one over the capability's registry and none over the manager Worker's — so its Cloudflare account token declared both axes correctly and reached no client. Five of thirteen kit secrets declared neither origin nor rotation. All thirteen declare both now: the payment rails' bundle is obtained from four consoles and replaced by a human, R2 access-key pairs are made at Cloudflare and remade there because no API mints one, media's Images and Stream token and turnstile's widget secret are obtained from Cloudflare and rolled by Cloudflare's own API. Each capability states the invariant — every registry entry appears in the manifest, and says where it comes from and how it is replaced — and each was watched failing: an entry declaring neither axis was planted in all five, and all five went red naming it.

- [`1c06ebc`](https://github.com/pithy-sh/pithy/commit/1c06ebc03d06fc61be392dac37422c0c160dcf46) Thanks [@kingmesal](https://github.com/kingmesal)! - A reconciliation run keeps one id across a replay, and three gates around it are made able to fail.
  
  `reconcilePayments` minted its run id in the driver body, outside every step. A Cloudflare Workflow does not resume inside the step it died in — it re-executes the driver from the top and serves every completed step from the journal — so a resumed pass minted a second id. The pages before the interruption had already audited their repairs under the first one, and the run record written at the end named the second. The runs table's only join to the audit trail pointed at nothing, on exactly the replay durable execution exists to survive. The mint is its own `mint-run-id` step now, so the journal returns the id the earlier pages were repaired under. Proved by driving a run, interrupting it, and resuming it against the same journal.
  
  The reconciliation run log's disclosure sweep ran over `PaymentsAdminReconcileRunsResponse.parse(body)`. Zod strips unknown keys, so both halves of the invariant examined a document the widening had already been removed from: an undeclared field crossed green. It reads the raw body now, and the case that plants one is in the suite. The catalog, purchase and entitlement sweeps beside it always read the raw body; this one alone did not.
  
  Its two walkers were a private copy of `@pithy-sh/core`'s `unpublishedIn`, added to the same file the extraction had just cleaned. There is one producer again.
  
  The entitlement-writer gate classified by literal syntax, per file, and three escapes were reproduced against it: a raw-SQL `insert into pithy_payments_entitlements`, a write through `d1SeedGroup` that no list of Kysely methods holds — `src/seeds/example.ts` really does this and was never examined — and a file whose accounted write absolved its unaccounted one. It names no verb vocabulary at all now. A site is any mention of the table, under either spelling, in code rather than a comment, located to the declaration holding it; a census says what each is, fails on a site it does not name and on an entry no site matches, and re-derives each writer's account from its own text. What it still cannot see is written down beside it.

- [`d0e1744`](https://github.com/pithy-sh/pithy/commit/d0e1744f75cd0520252d36efb7309875fe678327) Thanks [@kingmesal](https://github.com/kingmesal)! - No Workflow driver body reads a clock or a random source outside a step, and a gate over every shipped Workflow says so.
  
  A Cloudflare Workflow does not resume inside the step it died in. It re-executes the driver from the top and serves every completed step from the journal, so anything the body computes answers differently on the second attempt. [#328](https://github.com/pithy-sh/pithy/issues/328) moved payments' run id into a step for exactly that reason and left `const now = deps.now()` on the line above it — the same defect, one field over, in the fix for it. `startedAt` was therefore recomputed on resume, and a run interrupted at nine and resumed at three recorded a start six hours **after** the repairs its own id is stamped on. The runs table exists to answer "when did this pass run and what did it fix", and its answer was a row that began after its own work.
  
  The id and the clock are minted together in one `start-run` step now (which replaces `mint-run-id`), as epoch milliseconds, because a journal round-trips JSON. Proved by driving a real interrupt-and-resume with a clock that moves six hours, and asserted over the work rather than over a constant: no row the run repaired was written before the run says it started.
  
  The sweep found three more, in three capabilities. `TestersDailyWorkflow` read `new Date()` in its body, and `now` decides the day key every snapshot is written under — a pass that began at 23:50 and resumed after midnight wrote the cohorts it had finished under yesterday and the rest under today, and the darkness histogram cannot be recomputed after the fact. `EmailSendWorkflow` read its clock a frame down, inside `buildSendDeps`, so a batch resumed the next day dated its remaining jobs and every link expiry with it. `runAtRestKeyRotation` read one for the key version it stamps. All three are journalled. Leaderboard's `RankRefreshWorkflow` already did this correctly and is what the others now look like.
  
  The gate is `packages/cli/src/ci/workflowDrivers.ts`, and it states where a value may be produced rather than listing the ways to produce one: **a driver body may not evaluate a nullary call or a nullary construction.** A call with no arguments cannot compute its answer from its input, so the answer came from outside the program — which closes over `Date.now()`, `new Date()`, `crypto.randomUUID()`, `performance.now()`, the injected `deps.now()` that no list of global names could have caught, and the sixth spelling nobody has written yet. A function-like node is a definition rather than an evaluation, so `now: () => new Date()` handed to a step stays legal and a `step.do` callback needs no special case; a call into the module's own functions is followed, which is how email's clock was found.
  
  The population is discovered, never declared: every class extending `WorkflowEntrypoint`, plus every function taking a step runner — itself recognized by shape, as any interface whose one member is `do(name, callback)`. Fourteen Workflows and four delegates, asserted exactly and cross-checked against the `className` every `WorkflowSpec` declares, which is a second enumeration maintained for an unrelated reason. Three of the fourteen do not live under `src/workflows/`, so a gate that had globbed that directory would have covered eleven and reported itself green — pithy-sh/pithy#326 finding 4, avoided by asserting the set rather than a floor. Each of the four defects was planted back into the real tree and named with its file, line, driver and expression; a fifteenth Workflow was planted and the population assertion failed on it.

- [`fa29441`](https://github.com/pithy-sh/pithy/commit/fa294411c8169e47f639c92e915fb248110bac08) Thanks [@kingmesal](https://github.com/kingmesal)! - Derive the entitlement census's own claim, and walk an array by everything it holds.
  
  Three gates that could not fail for the reason they exist.
  
  The entitlements census checked itself against the code in one direction. A writer's account was re-derived from the declaration's text on every run, so removing a guard failed — but `writes: false` was a bare claim nothing ever looked at, and an `insertInto(PAYMENTS_ENTITLEMENTS_TABLE)` added inside `keysToDerive` left the suite at eleven passed. Every mention is now classified from its own text and the census is compared against that, in both directions. The form list is positive: a mention matching none of them is not read as harmless, it is a failure quoting the line, so raw SQL and a Kysely verb nobody listed both land there rather than being absolved by omission.
  
  `unpublishedIn` stated that a container is one whose whole contents `Object.entries` returns, and then ran a different rule on arrays. `value.map` walks positions, and a position is not everything a plain array holds: `rows.cursor = "…"` sits on a prototype the walk accepts and was never visited — so a projection gate saw nothing, and `leavesIn`/`keysIn` built a permitted set with the field missing. `Object.entries` descends both branches now. An index key is still a position, reported as `[0]` and never a key a caller must permit.
  
  And the reconciliation read's anti-vacuity guard asserted its permitted facts with `toContain` over the serialized row, which a substring satisfies. It checks each one is present as a leaf. The catalog read beside it had the same slack — `"coins"` sits inside `"coins_100"` — and is fixed with it.

- [`ed1d57e`](https://github.com/pithy-sh/pithy/commit/ed1d57e1befc06a795f2ddd69d5b23c0697b8b53) Thanks [@kingmesal](https://github.com/kingmesal)! - Send the credentials link somewhere that names a console.
  
  `payments-provider-credentials` declared `documentation` as one page for five rails, and the page named no console for any of them. The field exists to end a search. That link cost the click and returned the reader to where they started.
  
  `PAYMENTS_RAIL_CONSOLES` now holds the deep link to each rail's settings screen — App Store Connect's Integrations page, Google Cloud's service accounts, Stripe's API keys, Lemon Squeezy's and Paddle's authentication settings. Five issuers, five hosts. `docs/commands/payments.md` carries them as a table, `documentation` points at that table by name, and `registry.test.ts` reads the file off disk and fails when a rail's console is not in it. The refusal an unprovisioned rail throws names that rail's console in `action`, where no link has to be rendered at all.
  
  `documentation` is one required URL and this secret has five issuers, so one string can be true of at most one rail. The entry points at ours because no company documents a competitor's console. That is a hop the field does not promise; the shape that would remove it is `SecretOrigin`'s, and it is argued in [#332](https://github.com/pithy-sh/pithy/issues/332).
  
  Turnstile's origin link moves from `turnstile/get-started/` to the widget-management dashboard page. The first is a hub offering three implementation methods and naming no console; the second carries the dashboard URL and says to copy the sitekey and secret key. Auth's four, media's two, storage's and secrets' were opened and reach a console or the API call that replaces one.
  
  Fixes [#332](https://github.com/pithy-sh/pithy/issues/332)

- [`8ec63d6`](https://github.com/pithy-sh/pithy/commit/8ec63d668270a82c3ee4d11d36dca718be7ac116) Thanks [@kingmesal](https://github.com/kingmesal)! - Five defects in the Paddle rail's sweep and webhook, two of them money and two of them credentials.
  
  **The sweep could never project a refund, and it poisoned the webhook's second chance.** `sweepPaddleEvents` asks Paddle for `adjustment.created` and `adjustment.updated`, and the adjustment map needs the transaction to tell a full refund from a partial one. The reader was optional and the sweep never passed one, so every swept adjustment answered "this deployment cannot read the transaction" — and recorded itself as handled, which made the webhook redelivery of the same `event_id` a duplicate the guard skipped. The sweep did not merely miss the refund; it stopped the webhook from catching it. The sweep now builds the reader from its own credentials and transport, so a caller cannot forget what it is never asked for, and the map refuses a caller that supplies none rather than degrading into a wrong answer.
  
  **A failed event was never retried.** The sweep set `processedAt` even when it wrote an error, and freshness is read off `processedAt` — so the next sweep counted the failure a duplicate, advanced the cursor past it, and no pass ever looked again. Halting the cursor in front of a failure only ever bought a second look that the row itself then refused. A failure now leaves `processedAt` null beside its error, which is the package's own drift signal.
  
  **A full refund delivered as two partial adjustments never revoked.** Full-versus-partial compared one adjustment's own total against the transaction's grand total, and Paddle raises an adjustment per refund: 99.00 refunded in two goes is two approved adjustments of 49.50, both partial, no revoke, and a fully refunded customer keeping what they bought. The comparison is now against every approved refund and chargeback against the transaction, summed — read with `include=adjustments`, merged by id so the adjustment in hand counts whether or not Paddle's include has caught up with it.
  
  **The webhook persisted whatever it was sent.** Any event type outside the transaction, subscription and adjustment sets was stored whole, and nothing in the schema narrows an unknown body. A destination subscribed to `client_token.*` therefore wrote a live client token into `pithy_payments_webhook_events` — Paddle redacts an api key's `key` and does not redact a client token's `token`. An event type this build does not act on is now recorded as its envelope alone: id, type, and when.
  
  **The sweep's `event_type` filter used an undocumented wire form.** It sent the key repeated. Paddle documents one key with comma-separated values for every `array[string]` parameter, verified against the live API. More to the point, the filter was the only thing keeping credential-bearing events out of D1, and a query parameter is a request honored by someone else's service. The form is now the documented one, and the sweep additionally records nothing outside the list it asked for — so an unhonoured filter costs a wasted page rather than a token in a table.

- [`8e01d2a`](https://github.com/pithy-sh/pithy/commit/8e01d2a386234c488d7ab2fb055888d043b2cd02) Thanks [@kingmesal](https://github.com/kingmesal)! - Gate three parts of the Paddle rail that shipped with no test that could fail.
  
  **The portal's owner filter.** `/payments/portal` reads the caller's own subscription ids and sends them to Paddle, which answers an authenticated cancel link per id — a bearer credential against that subscription. The route was green with the owner predicate deleted: the suite declared a Paddle portal fixture, wired it into the transport, and never set it, so nothing reached the route on that rail at all. Five cases now do, including two buyers on one deployment and a buyer who is a Paddle customer with no subscription of their own. Deleting the predicate, and replacing it with one that matches every user, each fail two of them.
  
  **The sweep/map agreement.** The test claiming "every swept type is a type the map projects, and every projecting type is swept" built its candidate list out of the swept list, so nineteen of its twenty-eight checks were tautologies and neither claimed direction was asserted. The candidates are now Paddle's own published catalog, transcribed from the API reference and independent of `events.ts`, and the two directions are separate tests: a set equality against what the map actually projects, and a per-type assertion that everything the sweep fetches projects. A type added to one and not the other fails, both ways round.
  
  **The reconcile pass's sweep step.** The `sweep-paddle` step, the `--rail` narrowing that skips it, `report.swept`, and the retention-gap warning had one line of test between them. Ten cases now cover which rails sweep and which do not, that the step runs before the first page, that the report says "did not look" and "looked and found nothing" differently, and that a ninety-day gap reaches the trail as a warning naming the run.
  
  Test-only. No behavior changed.

- [`556e848`](https://github.com/pithy-sh/pithy/commit/556e848e77706e4c7f94de7539c54b61766dc104) Thanks [@kingmesal](https://github.com/kingmesal)! - Separate "we finished this delivery" from "we gave up on it", so a purchase that failed to project can be projected.
  
  `pithy_payments_webhook_events.processedAt` had one documented meaning and three writers, and two of them meant something else. The webhook guard short-circuits on that column, so both wrong meanings silently stopped a purchase from ever being projected — on every rail, not only the one it was found on.
  
  **A delivery that arrived and failed is no longer marked processed.** `completeWebhook` wrote `processedAt` beside its error, so the guard answered the provider's retry `duplicate`, a manual replay reuses the same event id and was answered `duplicate` too, and the Paddle sweep read freshness off the same column and skipped exactly those rows. Nothing in the package repaired a failed delivery. It now leaves `processedAt` null beside the reason, and the next delivery reprocesses. Apple, Google, Stripe, Lemon Squeezy and Paddle each have an end-to-end case proving it.
  
  **A quarantined sweep event no longer blocks its own redelivery.** The sweep gives up after three attempts so one unprojectable event cannot hold the stream up; it stamped `processedAt` to do that, which also told the guard the event was finished. A quarantine that bounds a stall had become terminal — fixing the cause repaired nothing. There is now an `abandonedAt` column: invisible to the sweep, so the attempt count does not restart, and fully visible to a webhook delivery, which is what repairs it.
  
  **The state is derived, not stored.** `webhookEventState` classifies a row as `pending`, `failed`, `abandoned` or `finished`, and the two readers ask different questions of it by name — `isWebhookEventFinished` for the guard's short-circuit, `isWebhookEventOutstanding` for a repair pass. A stored status enum would have made the writers exhaustive and left every reader free to spell out its own predicate, which is where the defect actually lived. Two timestamps beside it answer *when*, which is what this table is read for, and cannot contradict each other the way an enum can contradict the timestamp beside it.
  
  `PaddleSweepReport.quarantined` is now the abandoned event ids rather than a count: an operator replays an id, not a total.

- [`ee5d3b5`](https://github.com/pithy-sh/pithy/commit/ee5d3b5e70e52df2e5b81bae327b21fcec5b1b99) Thanks [@kingmesal](https://github.com/kingmesal)! - Stop one bad Paddle event from holding the whole stream, and stop asking every adopter for a permission only refunds need.
  
  **A failure now costs a bounded number of runs, then a quarantine.** The last fix stopped writing `processedAt` beside an error so a failed event would be retried, and halted the cursor in front of it. That is right for a transient fault and wrong for a permanent one: a malformed event, a deleted transaction, a shape Paddle changed, and the sweep stands in front of it forever — at which point every later purchase is the one nothing ever finds. Neither "always skip" nor "always halt" is the answer, so the event row carries an `attempts` count and the sweep halts three times — three days, on a daily cron — and then marks the event processed with an error that names the quarantine, the attempt count and the last failure, and moves on. The count lives on the row because it is a fact about that row's handling, alongside the `processedAt` and `error` it is only ever read with. `PaddleSweepReport` gained `quarantined`, so a run that gave up on something says so.
  
  **`include=adjustments` is asked for only by the read that needs it.** Every transaction read sent it, and the docstring claimed a key without adjustment-read permission "simply gets no array back rather than a refusal". Paddle's permissions reference says the opposite — an `include` demands read permission on the entity included, and answers `forbidden` (403) without it — and the OpenAPI spec carries the same fact as `x-enum-permissions`. So a narrowly scoped key, which this kit tells adopters to use everywhere, had every transaction read fail. Only the adjustment map asks for the array now; checkout, verification and reconciliation work on `transaction.read` alone. The requirement is documented where it is real, and a refusal from the refund path names `adjustment.read` rather than leaving an operator to guess.
  
  **One unreadable transaction no longer discards its page.** `sweepPaddleEvents` parsed every event before returning and ran outside the caller's per-event guard, so one failed transaction read threw away the events ahead of it that had read perfectly. An event that cannot be read now comes back carrying its failure, and the caller halts at that one event.
  
  **The module doc no longer claims a safety net that does not exist.** It said this sweep was the only repair for a delivery that arrived and failed. It is not: `completeWebhook` sets `processedAt` even when it records an error, and the sweep reads freshness off that column, so the rows the claim named are exactly the rows it skips. Nothing in this package repairs a failed delivery today. `completeWebhook` is pre-existing across all four rails and is reported, not changed here.

- [`974cc31`](https://github.com/pithy-sh/pithy/commit/974cc313d8f5fe93a6a34d78cad5baf1a679f932) Thanks [@kingmesal](https://github.com/kingmesal)! - Gate the Paddle webhook path, where the two invariants proved on the sweep were never checked.
  
  **The recording allowlist, on the path that has no query filter.** `pithy_payments_webhook_events` must hold no client token, and the sweep proves it: a `client_token.created` is planted and the recorded rows are asserted not to contain the token. The webhook path had nothing, and it is the weaker of the two — the sweep at least *asks* Paddle for the types this build acts on, while a notification destination's subscribed-event list is set in Paddle's dashboard by a human and one on `*` delivers the token straight to the route. A signed delivery now goes through the real guard into real D1, and the stored row is asserted equal to the envelope alone. Restoring `payload: { ...event }` in `nothing()` fails it, and so does removing the allowlist test from `recordedPayload`.
  
  **The redaction, at the call site rather than in the function.** `recorded.test.ts` proved what `recordedPayload` returns. Nothing proved the event map used it: `nothing()` is the one line every unlisted type passes through, and putting `payload: { ...event }` back there left 70 files and 1402 tests green. Three cases now cover it — the client-token event by name, every type in Paddle's published catalog the map does not act on, each planted with a credential in its body, and the other direction, an acted-on type that projects nothing and must still be handed over whole. The population is Paddle's own enum, and the loop carries a floor so an allowlist grown toward `*` cannot empty it.
  
  **The ownership MAC on `/payments/purchases`.** `accountReferenceOf` ends `proofMatches(…) ? reference : null`, and that ternary is the whole authorization for the verify path — the one route where the attacker supplies both the transaction id and the stamp. Every existing case reached the *absence* branch: a stamp with no `pithy_ref_proof` is refused two `if`s earlier and the comparison never runs. Deleting the ternary left the entire `/payments/purchases — Paddle` block green. Six constructed forgeries now reach it — a proof minted under another destination's secret, one this deployment really minted for staging, a genuine proof lifted off another user's stamp, the right proof one hex digit off, sixty-four zeroes, and sixty-four non-hex characters — each naming the caller as its own owner, so the route's caller-vs-reference refusal cannot be what stops them. The same stamp with a proven MAC is accepted in the same case, so the refusals are the MAC and not the catalog.
  
  Test-only. No behavior changed.

- [`19312ab`](https://github.com/pithy-sh/pithy/commit/19312aba66567a06fa46ef3394711eadd3f8bd1e) Thanks [@kingmesal](https://github.com/kingmesal)! - Give Workflow steps a stated retry classification, and stop retrying answers that cannot change.
  
  A Workflow is chosen because of its retry semantics. A step that inherits the platform default has not decided — it has deferred, and the default is retry-everything. So `create` refusing a secret name that already exists, which is the write path working, was backed off and re-driven as though the name might stop existing. Measured against a real Workflow in `wrangler dev`: the duplicate write errored after **32.2 seconds**. It now errors after **0.9**, on the first attempt.
  
  `classifiedSteps` in `@pithy-sh/core/src/workflow/faults` is the seam. A capability states the error codes it retries and the reason a second attempt could answer differently; core answers for D1's vocabulary through the classifier `withD1Retry` already had, so a fault the inner layer refused to retry is terminal at the step too; everything else is terminal. Retry is opted into, never inherited. The conversion happens **inside** the step callback, because by the time a `step.do` promise rejects the retries have already been spent.
  
  Secrets and payments state theirs — `secrets/already_exists` and `secrets/not_found` are terminal, an unreachable Cloudflare API is not; an unreachable store fails a reconcile page so it re-drives, every other refusal about a purchase does not. Email's is stated and tested in `send/retryPolicy.ts` beside the `E_*` table it agrees with.
  
  `core/src/workflow/retryClassification.test.ts` is the gate: every Workflow entrypoint hands its step to the classifier and uses it nowhere else. It discovers the population from the tree, asserts it against two hand-written lists, and was planted against — a raw `step.do` and a newly added Workflow each fail it. The seven Workflows still on the platform default are listed there and tracked in [#348](https://github.com/pithy-sh/pithy/issues/348).

- [`a741e52`](https://github.com/pithy-sh/pithy/commit/a741e529a8fc85de2b6364ed3962e7074f0e3cdc) Thanks [@kingmesal](https://github.com/kingmesal)! - Settle what an orphan is, so the two paths that write its row agree.
  
  [#337](https://github.com/pithy-sh/pithy/issues/337) established that `processedAt` means *finished with*, and that a delivery which arrived and failed keeps it null so a redelivery or a replay can repair it. The Paddle sweep did not follow. It called `complete` on an orphan — an event with no `pithy_user` stamp, for a customer with no `provider_accounts` row — and its own doc said so on purpose. Both paths write the same row under `UNIQUE (rail, providerEventId)`, so whichever reached the event second saw what the first wrote. When the sweep got there first, the account linked, and Paddle redelivered, the guard read `processedAt` and answered `duplicate`. The purchase was never projected.
  
  An orphan is repairable. Nothing about the event is wrong; the world is missing a row that a checkout, a client submission or an operator will add. So the sweep abandons it rather than finishing it. `abandonedAt` is already the state for exactly this pair of answers: invisible to the sweep, so the cursor advances and one unlinkable customer does not stall every event behind them; not finished to the guard, so the delivery that follows the link still projects. It costs no attempts — no number of sweeps conjures a link, so the first look is as informed as the tenth. The run's report names the orphaned event ids rather than folding them into `ignored`, because a stuck sale must not read as a healthy number.
  
  The webhook path had the mirror of the same confusion. `completeWebhook` withheld `processedAt` whenever a reason was present, which meant a delivery carrying no transaction state was finished when the rail said nothing about it and outstanding when the rail explained why — a partial refund that takes nothing away, a token Play will not show us, a subscription Lemon Squeezy no longer knows. The explanation was the only difference, and an explanation must not be able to change a state. It cost the two things the column is read for: a null `processedAt` under an old `receivedAt` is the drift signal, and the short-circuit is what makes a retry storm cost one insert instead of a projection. Four of the five rails have no repair pass, so those rows never settled. The outcome is now three cases, not two: projected, finished with a note, and repairable with an error.
  
  `SweptEvent.failure` also carried its body to D1 without passing `recordedPayload`, the allowlist that keeps an unredacted Paddle client token out of `pithy_payments_webhook_events`. It was harmless because every type that can reach that branch is on the recorded list, but that is two lists agreeing rather than a control. It goes through the allowlist now, and the subset it was leaning on is asserted rather than assumed.

- [`790ef16`](https://github.com/pithy-sh/pithy/commit/790ef163f5d549d19b04e05e81c244af29bb997a) Thanks [@kingmesal](https://github.com/kingmesal)! - The pricing screen stops racing its own quote, and says which prices are estimates.
  
  Four defects from the review of [#334](https://github.com/pithy-sh/pithy/issues/334) and [#335](https://github.com/pithy-sh/pithy/issues/335), on the one screen whose entire job is showing a correct price.
  
  **A superseded quote no longer wins by arriving late.** Two `PricePreview` calls can be in flight at once — an anonymous visitor's location resolves under the query, or a country picker moves — and `usePricePreview` rendered whichever answered last. It now renders whichever was asked last: every quote takes a ticket, and only the holder of the newest writes state. The superseded answer is *ignored*, not canceled — Paddle.js takes no `AbortSignal` and hands back a bare promise, so there is nothing to cancel. A superseded *refusal* is ignored the same way, which is what stops a dead request blanking a price the visitor is already reading. Driven with two real in-flight requests answering out of order, against recorded sandbox quotes for two countries.
  
  **An estimated quote looks estimated.** `priceSummary` returns `{ headline, note, estimated }` and the scaffolded screen rendered the first two. United States tax resolves below the country, so a country-only quote comes back at 0% and the card is charged more — Paddle answers `postalCode: ""` rather than an error, which is why the flag exists. The screen now renders *Estimated.* beside the figure. Show what you know, label it, recalculate at the billing address: an estimate that resolves at checkout is correct behavior, and the label was the half being dropped.
  
  **One mount opens one checkout, under `StrictMode`.** Which is the mode `pithy ui add react` scaffolds — `client.tsx` wraps the router in it — so every adopter developing against Paddle got two overlays per buy click. `usePaddleCheckout` remembers the transaction it opened rather than trusting its effect to run once, and remembers the last id rather than a flag, so a second attempt (a second transaction) still opens.
  
  **The anonymous visitor is offered the way in, by name.** The pricing screen is public, because a stranger has to be able to read a price; `POST /payments/checkout` is `requireAuth()`, so its only action is not. A stranger used to get a Buy button, a refusal, and a redirect away from what they were doing. They now get one sentence and a sign-in link in place of the button, before the click. The price stays on screen either way.
  
  `PricingScreen` is exported with props, the way `SubscriptionScreen` already was: which control a visitor is offered and whether a quote is labeled are *rendered* facts, and no assertion about source text reaches them. `useSignedIn` is exported from the scaffolded router so a public screen can ask the question without being guarded by it — through the same optional glob, so a payments-only scaffold with no `session.tsx` still compiles and renders.

- [`e71663e`](https://github.com/pithy-sh/pithy/commit/e71663efcdcd3cf6a44ed635bea13c4f4c07b58f) Thanks [@kingmesal](https://github.com/kingmesal)! - Describe `quotedFrom`, and make a response-shape change fail the build.
  
  `GET /payments/pricing` gained `quotedFrom` and no document said so. The Routes table's gate checked the method and the path, so the row stayed true while the envelope under it changed — and an adopter had already built a quote seam on the field.
  
  The README now carries the response in full: `quotedFrom`'s three states and what each means, the supersession rule, and the resolver's precedence. A billing address is authoritative because Paddle settles tax on the transaction's address; an IP is an estimate and is labeled one; `customer` beats `address` beats `ip`, and `provisional` is true exactly when the source is the IP. `docs/paddle.md` says the same where it covers the pricing seam, in place of a paragraph that predated the resolver.
  
  `currentAmountMinor` and `listAmountMinor` are documented as what they are: the store's integers in the currency's smallest unit, where the number of decimals is a property of the currency. `500` is $5.00 and ¥500. Both documents say to read them beside `currency`, take the scale from the currency, or pass a rendered total through untouched — and that `/ 100` is wrong in every zero-decimal market, silently.
  
  `routeContract.test.ts` now holds `GET /payments/pricing`'s envelope against the README field by field, one level into the objects nested on it. A field added to the response and not to the document is a failing build. The list of envelopes it covers is frozen, and the reason it is not every route is written down beside it.

- [`78907e5`](https://github.com/pithy-sh/pithy/commit/78907e5578ce0fd815a184733751ddd3987cb35e) Thanks [@kingmesal](https://github.com/kingmesal)! - The barrel publishes every piece a catalog is assembled from, and a test says so.
  
  A catalog written in TypeScript — products built from a map of price ids, which is what makes those ids swappable between a sandbox account and a live one — needs a name for each piece it builds, and the *input* name rather than the output one: typing an unparsed product with `PaymentsProduct` demands `entitlements` and `clawback` back from an author the schema is about to default for.
  
  `PaymentsProductInput`, `PaymentsRailTogglesInput` and `PaymentsStripeSettingsInput` were already declared and already on the barrel. `PaymentsPaddleSettingsInput` was not, and neither were `PaymentsPaddleProduct`, `PaymentsPaddleSettings`, `PaymentsLemonSqueezyProduct` or `PaymentsLemonSqueezySettings` — so two rails' catalog pieces were reachable only by deep path while Stripe's were not. All five are exported from `src/index.ts` now.
  
  The rule is in a test rather than in this sentence: **everything `src/config/config.ts` exports, the barrel publishes.** It is derived from the source on every run, so a new export enrolls itself and a barrel edit that drops one goes red. `config.ts` is the one module an adopter writes against rather than calls, which is why it gets that rule and the rest of the package keeps the narrow one.

- [`247ff10`](https://github.com/pithy-sh/pithy/commit/247ff10f95112fbf1344a4c1f9e498592132dcc2) Thanks [@kingmesal](https://github.com/kingmesal)! - `maxRedemptions` said it stopped a second use. It stops one of the two ways a code is used.
  
  `DiscountTerms.maxRedemptions` described itself as "what actually stops a second use", and the advice an adopter takes from that is the dangerous half: *do not guard in your own record, the provider guards it.*
  
  Measured against the Paddle sandbox on 2026-08-14, a 50% recurring discount minted with `usage_limit: 1` was applied through `PATCH /subscriptions/{id}` to one subscription and then to a second. Both succeeded and `times_used` stayed `0`. It moved to `1` only when a transaction billed under the code completed, after which `POST /transactions` naming it was refused — "Discount usage limit has been exceeded". Paddle's reference says a usage counts on "a checkout, transaction, or the initial application against a subscription"; the third clause did not hold.
  
  So the limit guards the customer path and not the staff path. An adopter whose people comp by updating subscriptions rather than by sending customers to a checkout has no guard at all, and the failure is silent and gives money away. The `.describe()` now says that, with the measurement, and `docs/paddle.md` §14 carries it beside the charset and duration notes.
  
  **No counter was added, and that is the decision rather than the omission.** A count kept here would be a second answer to a question the store already answers, and it would be wrong the first time a code is redeemed anywhere this deployment is not watching. What an adopter gets instead is a true sentence about where the limit bites, so they can keep their own record where it does not.

- [`a79e073`](https://github.com/pithy-sh/pithy/commit/a79e073f59c9632b8eccbea2e4e1f6743d996bbc) Thanks [@kingmesal](https://github.com/kingmesal)! - Report one issue for one fault. `PaymentsConfig` was reporting the Paddle rail's six times.
  
  The Paddle rail-on/rail-off pair was declared twice: once beside Stripe's and Lemon Squeezy's, where it belongs, and once again inside the `for (const rail of PAYMENTS_RAILS)` loop that finds duplicate SKUs — comment and all. The loop body runs once per rail, so a project with the rail on and no `paddle` block was refused with six identical lines about one missing block, and the reasonable reading of a repeated error is that six things are wrong. The second copy is gone.
  
  Nothing was charged wrong; this is a config-time error path. What it cost was legibility at the moment an adopter can least spare it, and it was getting worse: the copy sat inside a loop over rails, so a sixth rail would have made it seven.
  
  Nothing caught it because every assertion asked *whether* the config was refused and *what* the refusal said, and both stayed true six times over. So the tests now count. Each of the three rails that demands a settings block asserts exactly one issue in both directions — block missing while the rail is on, block present while it is off — and one more asserts the count holds however many rails and however many products the config has, which is the property a rule pasted into either loop breaks.

- [`a35e37b`](https://github.com/pithy-sh/pithy/commit/a35e37b0b5f9116ecfa633b8f8df968ce67d964d) Thanks [@kingmesal](https://github.com/kingmesal)! - Every Worker this kit deploys now runs the compatibility date its adopters run.
  
  Nine of them were pinned at `2025-01-01` — the leaderboard rank pass, the secrets manager, and the email, media, payments, storage, support, testers and vector Workflow hosts. Fifteen months of workerd behind them, and not one of it chosen: a new capability's `wrangler.jsonc` is written by copying a sibling's, so the first Worker's unconsidered default reached the ninth. Seventeen `vitest.workers.config.ts` files had copied it too, which is the worse half — a harness pinned behind the Worker it is evidence about is not evidence, and [#385](https://github.com/pithy-sh/pithy/issues/385) spent a day on a phantom `unhandledrejection` only the harness could still produce.
  
  **The date is `2026-06-01`, and `2026-03-03` was declined.** `2026-03-03` is the minimum that fixes [#385](https://github.com/pithy-sh/pithy/issues/385)'s behavior, and the minimum that fixes the last bug is exactly what `2025-01-01` once was. `2026-06-01` is what `pithy init` already scaffolds and what `templates/starter` already states, so the kit's own Workers run what its users run and this tree holds one date rather than two.
  
  It is stated once, in `compatibility.ts` at the repository root, with the argument beside it. The workers configs import it. The `wrangler.jsonc` files cannot — JSONC has no imports — so each states the literal under a comment pointing there, and `cli/src/ci/compatibilityDates.test.ts` fails on any Worker manifest behind the floor, any workers config that writes a date instead of importing it, any Worker run ahead of the harness that exercises it, and any scaffolder stamping an adopter's first Worker behind the kit. All four were planted and watched go red.
  
  **Nothing changed under the move.** Every workers suite was run before and after: 17 packages, 2,212 tests, the same pass on both sides. The one deliberate difference is `@pithy-sh/auth`, which drops the explicit `unhandled_rejection_after_microtask_checkpoint` [#385](https://github.com/pithy-sh/pithy/issues/385) added — the date is three months past where workerd turns it on. That removal is the proof the date took effect rather than a tidy-up: with the flag gone and the date set back to `2026-03-02`, the two phantom rejections return.

- [`7e7af9d`](https://github.com/pithy-sh/pithy/commit/7e7af9d9ff93b2692e0de920819ea12146cdb6c1) Thanks [@kingmesal](https://github.com/kingmesal)! - The four client projections declare what they project, so a capability cannot quietly change it.
  
  `Capability.client` is typed `(context) => ClientProjection` — `{ enabled: boolean }` and a JSON catchall. It accepts anything a projection could return, so each capability's real shape existed only as an inferred object literal inside a closure and was erased at the interface. A projection that stopped emitting a field compiled; a projection that started emitting a store-only SKU compiled; `virtual:pithy/*` said otherwise in a browser.
  
  Each of the four now declares its shape and returns it: `AuthClientProjection`, `PaymentsClientProjection` (with `PaymentsClientProduct`), `SupportClientProjection`, `TurnstileClientProjection`, each in its package's `src/client/projection.ts`.
  
  **The declaration is the source of truth, not a restatement of the literal.** Nothing in it is derived from the producer — no `ReturnType`, no `typeof`, no inference from the config schema — so widening the config does not widen the projection, it goes red. A third Turnstile widget mode, a fourth product kind, and a fourth Paddle checkout mode are each a compile error at the `client:` that would have carried them into a bundle. So is a dropped field, at every depth, and a grown one — a product's Apple SKU, auth's `baseURL`, support's per-account rate.
  
  `PaymentsClientProduct` is annotated on the `.map` callback rather than on the array it builds, and the difference was measured: on the array, the element literals are no longer fresh by the time they are checked, and a product that grew an `apple` SKU passed silently.
  
  The projected values do not move. `@pithy-sh/vite`'s `clientEnv.test.ts` — the gate that holds `templates/client-env.d.ts` against these projections — is unchanged and green.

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

- [`90b75db`](https://github.com/pithy-sh/pithy/commit/90b75db56c333e478b3ddf569968465478168b4b) Thanks [@kingmesal](https://github.com/kingmesal)! - `previewPrices` returns a price again. `readPricePreview` read `currencyCode` and `details` at the top
  level of Paddle's answer, but `PricePreview()` resolves `{ data, meta }` and everything a price is made
  of is under `data`. Every real answer was refused, and because a refusal is deliberately not an error —
  it arrives as `PAYMENTS_UNREADABLE`, which a screen renders as the absence of a number — the rail was
  dead in the browser while the suite was green.
  
  It was green because the five recorded sandbox answers were saved one level in, at `response.data`, and
  the reader was written to agree with them. So the fixtures now carry the envelope, which is what the
  reader is actually handed; with them at the right depth the old reader fails all twenty-two assertions
  that touch them. A recording saved at the wrong depth is a gate that cannot fail.
  
  An already-unwrapped record is still accepted, so an adopter who unwrapped before calling this is not
  broken by the repair.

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

- [`fc9aafb`](https://github.com/pithy-sh/pithy/commit/fc9aafb7f0325c3cf346821cb88c4c48893acd61) Thanks [@kingmesal](https://github.com/kingmesal)! - A plan change quote states the halves each figure reconciles, so a person can arrive at it.
  
  `update_summary` answers a net — *$48.83 to pay* — and a screen showing it beside a $18 price and a
  $110 price shows a number no arithmetic on the page reaches. The honest reading available to somebody
  looking at it was that the store had it wrong. It did not: $51.16 of the new plan over the days left,
  less $2.33 of the old one already paid for them. Both figures come from the same summary the net does.
  
  `SubscriptionChangeQuote` carries them now. `settles.madeUpOf` is the `{ charge, credit }` a settlement
  reconciles; `recurring.madeUpOf` is the `{ beforeTax, tax }` a renewal does, so *$119.76 a month* can
  say which part of it is tax. Both are on the wire in `PaymentsSubscriptionSettlement` and
  `PaymentsSubscriptionQuote`, and both are **nullable** rather than optional.
  
  **Null is a whole answer.** A store that stated the net and not its halves has said everything the
  customer is being asked to agree to, and a rail that cannot state a half in full must not state it in
  part. `quotedOrNull` never throws: a half with no currency, or a currency the other half does not
  share, yields `null` for the pair rather than a guess or an error — which is why a quote that used to
  render still renders, unchanged, everywhere the store is terse.
  
  Nothing is computed from them and nothing checks them against the net. The moment this page did
  arithmetic on a store's answer it would be claiming to have audited it.
  
  Fixes [#465](https://github.com/pithy-sh/pithy/issues/465)

- [`2bfb410`](https://github.com/pithy-sh/pithy/commit/2bfb41068b43979e5ff127b20bb5193b7a724410) Thanks [@kingmesal](https://github.com/kingmesal)! - A reconciliation pass can be started through the control plane, instead of waiting for the cron.
  
  Reconciliation is the repair path for a dropped `subscription.updated` webhook: until a pass runs, a
  customer who paid holds no entitlement and a customer who canceled still does. There was a read of the
  run log and no way to start one, so the answer to *"my subscription isn't showing up"* was
  `pithy payments reconcile` — a laptop, a checkout and a Cloudflare API token — or nothing until 04:00.
  
  `POST {base}/admin/reconcile-runs` starts a pass and answers `{ started, runId }`.
  
  **`payments:reconcile:run` is its own scope, and that is the sharpest split in the list.** Reading the
  log says whether the nightly repair has been firing; starting a pass calls the store, walks the catalog
  and *writes entitlements* — granting what a webhook never granted, revoking what a missed cancellation
  left standing. A health monitor holding `:read` to alarm on a stopped cron must not be able to move
  somebody's access, and `scopeCovers` matches exactly, so it cannot.
  
  **A missing Workflow binding refuses rather than degrading.** `triggerWorkflow` skips an `optional` job
  with a warning, which is right for a background dispatch on a request that works without it. It is wrong
  here: somebody pressed a button to make a pass happen, and `202 started` over a pass that will never run
  is the one answer worse than a refusal. The binding is resolved directly, and its absence is a 501 —
  `payments/reconcile_not_provisioned` — naming the deploy that fixes it. Not a 404, which sends a reader
  looking for a typo, and not a 500, which sends them to logs for something that did not fail.
  
  Idempotent, like the pass itself: a second press while one is in flight starts nothing and says
  `started: false`, which is true rather than a 409 that reads as a fault.
  
  Fixes [#469](https://github.com/pithy-sh/pithy/issues/469)

- [`d60ab04`](https://github.com/pithy-sh/pithy/commit/d60ab043db43313b45bf1319ed37d4be2037e0bc) Thanks [@kingmesal](https://github.com/kingmesal)! - A note a provider read produced no longer finishes a webhook row, and linking an account projects the purchases that were waiting for it.
  
  Three rails derive their note from a call to the store — Play has no purchase under the token, Lemon Squeezy no longer knows the subscription, Paddle will not show the transaction an adjustment names. That answer can be a race, and finishing the row on it made the redelivery carrying the better answer a `duplicate`. A note now says where it came from, and only one the delivered bytes state is terminal.
  
  An orphan got exactly one owner resolution, at the moment nobody could answer it. The account link is the signal no store redelivers on, so every path that writes a link now replays the rows abandoned for want of it. Stripe and Paddle can replay their own recorded payloads; the rails whose stored body is a signed blob are unchanged.

- [#195](https://github.com/pithy-sh/pithy/pull/195) [`10c65c5`](https://github.com/pithy-sh/pithy/commit/10c65c5be50dfec0c9f3d838fbed7e2b17c08319) Thanks [@kingmesal](https://github.com/kingmesal)! - A module that imports `cloudflare:workers` exports nothing a non-runtime module could want.
  
  That has been the rule since [#172](https://github.com/pithy-sh/pithy/issues/172) and [#180](https://github.com/pithy-sh/pithy/issues/180) — the same defect twice, where a Node-side caller imported a constant out of a Durable Object module and got the whole Workers runtime behind it. The symptom is `Could not load pithy.config.ts`, which names the config rather than the import, and [#172](https://github.com/pithy-sh/pithy/issues/172) cost real time for exactly that reason.
  
  Three modules still offered one. `REFRESH_BATCH_CHUNKS` moves from `leaderboard`'s `rank/worker.entry.ts` to `rank/materialize.ts`, beside the chunk size it is counted in. `auditLogEmit` and `logReconcileReport` move from `payments`' `workflows/worker.ts` to `workflows/report.ts`, and `logPassComplete` and `logCohortFailure` from `testers`' `workflows/worker.ts` to its own `workflows/report.ts`. Each runtime module imports from its pure sibling; nothing else changes for a caller, and none of the five was live.
  
  `configEntrypoints.test.ts` now states the invariant rather than listing the files. It reads every runtime module in the tree and requires each value export to be a class extending a `cloudflare:workers` base, or the worker's default handler — a type export is free, since it erases. Enumerating known instances is what produced the second and third of every defect class here, so this asks the question about the module.
  
  The two `report.ts` modules' tests are node tests now. They were workers-project tests only because the functions sat beside a `WorkflowEntrypoint`; that they load in a plain Node process at all is the proof.
- Updated dependencies [[`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64), [`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64), [`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64), [`bd6b339`](https://github.com/pithy-sh/pithy/commit/bd6b339d155ee5ec0746f42f5fb0e39d21a8f33d), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`bd9899e`](https://github.com/pithy-sh/pithy/commit/bd9899edc6af695a1ac795e83ff4cb073fd2d929), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`84beb3b`](https://github.com/pithy-sh/pithy/commit/84beb3b050b9f3643cfee9a11578a780cabd08df), [`35aabdd`](https://github.com/pithy-sh/pithy/commit/35aabdd1f1153ac0ccedff35f224cf9ac596daa2), [`5e93279`](https://github.com/pithy-sh/pithy/commit/5e9327927c0f59e1d94387f2880ddba0043ec600), [`30c6404`](https://github.com/pithy-sh/pithy/commit/30c6404bfe7b17821daf4ec9458b56939866aa14), [`e38b5ff`](https://github.com/pithy-sh/pithy/commit/e38b5ffefcf9a48e61a34da8811188bee3ea74c9), [`d597eb3`](https://github.com/pithy-sh/pithy/commit/d597eb3c6f07c8bb47f5c00c19f7402f8327a46d), [`e04870f`](https://github.com/pithy-sh/pithy/commit/e04870fab31169f0721e9625ef8609f66a0a9f5d), [`27be7e1`](https://github.com/pithy-sh/pithy/commit/27be7e18ec4b014ab9a45785ae34802920c7ccc0), [`a75a932`](https://github.com/pithy-sh/pithy/commit/a75a932b642026ed146f24bf63914ce6f0d8943f), [`da4525b`](https://github.com/pithy-sh/pithy/commit/da4525b6097fb2f8eca3a06b4a0e02ad66634b3d), [`550252e`](https://github.com/pithy-sh/pithy/commit/550252e8304bc1f9a6bf94d440c50f8a6b974616), [`3a75222`](https://github.com/pithy-sh/pithy/commit/3a752227e5030eb8f01668e1540a057b26cad163), [`7eef492`](https://github.com/pithy-sh/pithy/commit/7eef492699697a1c964da9d54059caef54c51ff9), [`704f8fa`](https://github.com/pithy-sh/pithy/commit/704f8faf6e94aafe115df7d74ac34b1f868b211f), [`08c317c`](https://github.com/pithy-sh/pithy/commit/08c317cd8b897be5e744c7d3483f4126f67b3b8a), [`57c6df1`](https://github.com/pithy-sh/pithy/commit/57c6df11e5e553de8b034aba66db929dbd165c3e), [`0f912a2`](https://github.com/pithy-sh/pithy/commit/0f912a2677ea731d16659cf6d3f5e98b11d3c53f), [`953ff0e`](https://github.com/pithy-sh/pithy/commit/953ff0e3939024c1c00beb95fcb900a9ac22497a), [`16115c4`](https://github.com/pithy-sh/pithy/commit/16115c463287cd9222aaa05f9658020e43ec41b7), [`973d79f`](https://github.com/pithy-sh/pithy/commit/973d79ffbd0f79ff63a2055fd41d44c4529f0a6d), [`67a367b`](https://github.com/pithy-sh/pithy/commit/67a367bb1a52e9120b86f4947e9e4c43451d54e8), [`b0275f0`](https://github.com/pithy-sh/pithy/commit/b0275f0fef37a3c6434df108958c1e2a2bc9ee1e), [`2d014a2`](https://github.com/pithy-sh/pithy/commit/2d014a29940281261a79deaba2d24a61339e3d80), [`3609c2a`](https://github.com/pithy-sh/pithy/commit/3609c2a56e7388e1931dcb52be74390df38d6472), [`1cf67d1`](https://github.com/pithy-sh/pithy/commit/1cf67d1a8f6e94be70643d6e3c4779eb0913612c), [`6ba91d8`](https://github.com/pithy-sh/pithy/commit/6ba91d8f967bd42460a81338a3629ce08b51b8a9), [`3ad79d5`](https://github.com/pithy-sh/pithy/commit/3ad79d588d0dbac87003bdbf452443775529d7a3), [`df8362f`](https://github.com/pithy-sh/pithy/commit/df8362f77007dbd9b3248785eaab0231967426ea), [`d0e1744`](https://github.com/pithy-sh/pithy/commit/d0e1744f75cd0520252d36efb7309875fe678327), [`fa29441`](https://github.com/pithy-sh/pithy/commit/fa294411c8169e47f639c92e915fb248110bac08), [`19312ab`](https://github.com/pithy-sh/pithy/commit/19312aba66567a06fa46ef3394711eadd3f8bd1e), [`ffb4dfe`](https://github.com/pithy-sh/pithy/commit/ffb4dfe135a3b3bb306d9ba7a14aaa7103db14e2), [`de57027`](https://github.com/pithy-sh/pithy/commit/de57027baf1d17e3554ba7da0821224fc2457bb1), [`84e3325`](https://github.com/pithy-sh/pithy/commit/84e332579c3ce5ac2c8e0d4f5e7134a4d8105413), [`513483b`](https://github.com/pithy-sh/pithy/commit/513483b8476fd6c32ea5e880211b869a2bb8a7cb), [`3bca514`](https://github.com/pithy-sh/pithy/commit/3bca514e9bfbe1bab8ddc62a8da622af252780ea), [`5f1dd10`](https://github.com/pithy-sh/pithy/commit/5f1dd10965494118a94ef5f0f11c1fd8726b9674), [`fc7f19f`](https://github.com/pithy-sh/pithy/commit/fc7f19f6a4248eef00c98d6e907a14846a99a169), [`6e3c977`](https://github.com/pithy-sh/pithy/commit/6e3c977fe0aa7d0644aeac8a07c4032b5432d764), [`fe6081a`](https://github.com/pithy-sh/pithy/commit/fe6081a7d517789e81b7772ed2dea7a56a2fb745), [`bc3c8ec`](https://github.com/pithy-sh/pithy/commit/bc3c8ec8efb26028878aaf5bac1d276ff159149e), [`cd5c150`](https://github.com/pithy-sh/pithy/commit/cd5c1504739fbf39513cd5b0dc469093007df903), [`5ff5dd1`](https://github.com/pithy-sh/pithy/commit/5ff5dd1ad98c9ab469436c7fa2425e38c0662a18), [`b1bf0fb`](https://github.com/pithy-sh/pithy/commit/b1bf0fbee38e1f2e3854b529502e8046f7327f49), [`a2a6e83`](https://github.com/pithy-sh/pithy/commit/a2a6e832b2fde486dc1dfd3fe1e47189d7b872c4), [`52a7896`](https://github.com/pithy-sh/pithy/commit/52a7896a425163dd00c751fa9928d4b48e7b177f), [`0d14086`](https://github.com/pithy-sh/pithy/commit/0d140860f5907f04fc362f9f9e4debe2b21328e9), [`97cd84a`](https://github.com/pithy-sh/pithy/commit/97cd84ad01b94e6392de31f48eee7fcd7d23d653), [`a35e37b`](https://github.com/pithy-sh/pithy/commit/a35e37b0b5f9116ecfa633b8f8df968ce67d964d), [`bc1ddf1`](https://github.com/pithy-sh/pithy/commit/bc1ddf137d253790dc74633b09cb505fb1865bd6), [`47e40ff`](https://github.com/pithy-sh/pithy/commit/47e40ff274e03100da64b87f5af190bf3025f2e4), [`36a66e7`](https://github.com/pithy-sh/pithy/commit/36a66e70630552c86722c71e62783a42cc094f27), [`36a66e7`](https://github.com/pithy-sh/pithy/commit/36a66e70630552c86722c71e62783a42cc094f27), [`2ea39d9`](https://github.com/pithy-sh/pithy/commit/2ea39d946f458d78a25fa54f47584cd98a982dfc), [`2ea39d9`](https://github.com/pithy-sh/pithy/commit/2ea39d946f458d78a25fa54f47584cd98a982dfc), [`0986bda`](https://github.com/pithy-sh/pithy/commit/0986bdaac380f740c1fbc2953078f5e23137f356), [`0133b53`](https://github.com/pithy-sh/pithy/commit/0133b53ccec0eb03664bb3ff289a19f4c716d33c), [`8c90e2c`](https://github.com/pithy-sh/pithy/commit/8c90e2c5b22b5a16e8372450af0d8068cfdacd29), [`4ef5951`](https://github.com/pithy-sh/pithy/commit/4ef595178dddfc38e128f16c560cb9aa7769f1ae), [`05fb8b4`](https://github.com/pithy-sh/pithy/commit/05fb8b4c83d0cd2aa923709cc0dac00010b1971d), [`55af6d2`](https://github.com/pithy-sh/pithy/commit/55af6d2e421b8f476901e914124648e0c0ba0334), [`802513a`](https://github.com/pithy-sh/pithy/commit/802513a473828eee404b08d328a912b6b1faa8a4), [`31a7620`](https://github.com/pithy-sh/pithy/commit/31a7620a6bc5a05d43a4ec00cb4395af28fff0a5), [`2337456`](https://github.com/pithy-sh/pithy/commit/2337456baed2faba0372d19d88489eb4ad80254b), [`31dd6e9`](https://github.com/pithy-sh/pithy/commit/31dd6e935b157a5dac4d23eec9ca2f5b60b4f3b3), [`1071ace`](https://github.com/pithy-sh/pithy/commit/1071aceaad8a9d9e4acc9ac8b14c239cdc6ffe31), [`c9f2016`](https://github.com/pithy-sh/pithy/commit/c9f2016f3472213f9360bce740cac969f1efb632), [`a9d0368`](https://github.com/pithy-sh/pithy/commit/a9d0368637888d18a136251e41e97de3dd08347b), [`067355c`](https://github.com/pithy-sh/pithy/commit/067355c9eb378744ea2f98a368a5f46a07e74fca), [`818a596`](https://github.com/pithy-sh/pithy/commit/818a59624d1b2fa4370cd713abb66f3bdbbc746f), [`829ead9`](https://github.com/pithy-sh/pithy/commit/829ead903f8b41574f3581d659761e88a2d56d9a), [`b9219d8`](https://github.com/pithy-sh/pithy/commit/b9219d83ab90b7bc69ede9b590f2cc7ee5855d35), [`2bfb410`](https://github.com/pithy-sh/pithy/commit/2bfb41068b43979e5ff127b20bb5193b7a724410), [`aaaeeff`](https://github.com/pithy-sh/pithy/commit/aaaeeffce8e921e2dbf71e946768cffd1da6cace), [`bb65b40`](https://github.com/pithy-sh/pithy/commit/bb65b409a2c1fcdf262de7d39c00314ff135979c), [`dd224b1`](https://github.com/pithy-sh/pithy/commit/dd224b1aeffcb0bc9b0c105015acc5b460817d94), [`dd224b1`](https://github.com/pithy-sh/pithy/commit/dd224b1aeffcb0bc9b0c105015acc5b460817d94), [`3c8ffb3`](https://github.com/pithy-sh/pithy/commit/3c8ffb30480595354e83447c8dda2e2e9611f4a1), [`0ee382b`](https://github.com/pithy-sh/pithy/commit/0ee382b9c6eafbbe42f79fd9ac225ed11bbfb03f), [`fcb9502`](https://github.com/pithy-sh/pithy/commit/fcb950247371ca44c978b600d5bc1bdbd72b93b9), [`1f6afb8`](https://github.com/pithy-sh/pithy/commit/1f6afb89661b03639018c6854616d8a26931d24b), [`c645d19`](https://github.com/pithy-sh/pithy/commit/c645d190022da1bde420d1f03c30bbd98f007234), [`c58405e`](https://github.com/pithy-sh/pithy/commit/c58405ef35bf57cbd0ddf70c5f8651bba90d6b4f), [`67d2cc4`](https://github.com/pithy-sh/pithy/commit/67d2cc4633f0fd66e328092e2aabce1dead48713), [`5668f08`](https://github.com/pithy-sh/pithy/commit/5668f0874a8df0fa9ad8477f3e1b48b46c181054), [`a4ab423`](https://github.com/pithy-sh/pithy/commit/a4ab423f07fd8d77061930c602444d5e9562d208), [`6f31178`](https://github.com/pithy-sh/pithy/commit/6f311786f8e2784d4fae7d95c9070e16e37e48c5), [`288848e`](https://github.com/pithy-sh/pithy/commit/288848e849f2aadf1f9444b3db03d94b781a0e1b), [`d74ce14`](https://github.com/pithy-sh/pithy/commit/d74ce140f5c19848eb7415d6b6ee86815107f83c), [`14ea4eb`](https://github.com/pithy-sh/pithy/commit/14ea4ebc48d29c0ee4bce102998afdadba39458f), [`af1871b`](https://github.com/pithy-sh/pithy/commit/af1871b7e467d4e69e287038deaa0023e9c94ac3), [`e92a9a0`](https://github.com/pithy-sh/pithy/commit/e92a9a0d3658745909e36d7d4c42a53716351653), [`535755a`](https://github.com/pithy-sh/pithy/commit/535755a799a16e290b745eb18cf50aba6113bbbe), [`a9fe34f`](https://github.com/pithy-sh/pithy/commit/a9fe34f7d3a1ec4bb881de3604b0f37d7ebcf982), [`f238b0a`](https://github.com/pithy-sh/pithy/commit/f238b0a63d16608bf203ffc763f800f29d535a80), [`b22db91`](https://github.com/pithy-sh/pithy/commit/b22db91d2dcd39b4c95bd53f082c98e5df952fff), [`0ad7c74`](https://github.com/pithy-sh/pithy/commit/0ad7c744a8898824e1dc9de075afec7dd81f079a), [`4b57172`](https://github.com/pithy-sh/pithy/commit/4b57172c27bf872d751f1bbe48eff412aedb9c02), [`2811006`](https://github.com/pithy-sh/pithy/commit/2811006b836a63d56002e0858ec6db697698807e), [`d42946d`](https://github.com/pithy-sh/pithy/commit/d42946d4ad2c6b78240fb99f29fb85dc5ff30ae2), [`309a384`](https://github.com/pithy-sh/pithy/commit/309a38476c57f4d33e01f67cc08f06436bf292e2), [`5dc508a`](https://github.com/pithy-sh/pithy/commit/5dc508a20d19c6e03beca35b799df8df9e772252), [`241ce03`](https://github.com/pithy-sh/pithy/commit/241ce0371d16cd9883ac7fdb7badc04247ca3a04), [`fdba68c`](https://github.com/pithy-sh/pithy/commit/fdba68c1daffe094d566b0f37ba305ca2f715f85), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`e5b8a60`](https://github.com/pithy-sh/pithy/commit/e5b8a6072612d8e0a331833c0bc6e2b7c86b9ce4), [`14ea4eb`](https://github.com/pithy-sh/pithy/commit/14ea4ebc48d29c0ee4bce102998afdadba39458f), [`5d69fb5`](https://github.com/pithy-sh/pithy/commit/5d69fb57c06d6a8d28a2bce43ccc3cf6e0c04097), [`d60788a`](https://github.com/pithy-sh/pithy/commit/d60788ac98e4317368156bdac438cebd621788a2), [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6), [`16163db`](https://github.com/pithy-sh/pithy/commit/16163dbc7ef1e4a2f01410edc94253f406fcd503), [`1e8c8c7`](https://github.com/pithy-sh/pithy/commit/1e8c8c7f80ca5f3b96ad48c859c90ac264c6c3f3), [`532e438`](https://github.com/pithy-sh/pithy/commit/532e4381fe863d723734cb16841411d5d7541c52), [`96e5f51`](https://github.com/pithy-sh/pithy/commit/96e5f5120fd496665bb1019d8465183ae9e02e5a), [`24ae9cd`](https://github.com/pithy-sh/pithy/commit/24ae9cd339894399b424506902bcf7076ff6530b), [`9b5f242`](https://github.com/pithy-sh/pithy/commit/9b5f242a1e522feb1f7c04d7357bcdbc590bce9d), [`b84ec9e`](https://github.com/pithy-sh/pithy/commit/b84ec9ec2b785d4756067f6fdc8c4780bf978e1e), [`0bb29e2`](https://github.com/pithy-sh/pithy/commit/0bb29e26617e3003ea1229415b623e0bb658f205), [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6), [`20c4f6c`](https://github.com/pithy-sh/pithy/commit/20c4f6c55b628318a700840ca9584b433eeaca3d), [`3c011eb`](https://github.com/pithy-sh/pithy/commit/3c011eba0febe0f9c2a179388e48905beae17e1e), [`3a65e71`](https://github.com/pithy-sh/pithy/commit/3a65e71641d23d34a73d0b73128c7c02f0e65410), [`6f31178`](https://github.com/pithy-sh/pithy/commit/6f311786f8e2784d4fae7d95c9070e16e37e48c5), [`3a65e71`](https://github.com/pithy-sh/pithy/commit/3a65e71641d23d34a73d0b73128c7c02f0e65410)]:
  - @pithy-sh/core@0.1.0
  - @pithy-sh/secrets@0.1.0
  - @pithy-sh/ledger@0.1.0
