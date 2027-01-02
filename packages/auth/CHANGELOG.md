# @pithy-sh/auth

## 0.20.1

### Patch Changes

- [#1162](https://github.com/pithy-sh/pithy/pull/1162) [`226e2e0`](https://github.com/pithy-sh/pithy/commit/226e2e071eb68ba0d6a2360334b1186502ad135d) Thanks [@kingmesal](https://github.com/kingmesal)! - Each app, Worker and environment now gets its own rate limits. Apps in one Cloudflare account used to share them. Existing projects keep their ids, and `pithy doctor` names the ones to change.

## 0.20.0

### Minor Changes

- [#1154](https://github.com/pithy-sh/pithy/pull/1154) [`86230c2`](https://github.com/pithy-sh/pithy/commit/86230c27294dc312849fd45935327ffb97e186db) Thanks [@kingmesal](https://github.com/kingmesal)! - Guests can now have accounts. Turn on `methods.guest` and an app gets one on first launch, gated by attestation. Add an email later and the account keeps its id.

- [#1157](https://github.com/pithy-sh/pithy/pull/1157) [`f9f6d68`](https://github.com/pithy-sh/pithy/commit/f9f6d6834948e161af952ff34fbda2dfa4ad2caf) Thanks [@kingmesal](https://github.com/kingmesal)! - Operators can now reset an abusive handle. The player gets a random one and can pick another right away. The old handle is blocked until an operator unblocks it.

### Patch Changes

- Updated dependencies [[`86230c2`](https://github.com/pithy-sh/pithy/commit/86230c27294dc312849fd45935327ffb97e186db), [`f9f6d68`](https://github.com/pithy-sh/pithy/commit/f9f6d6834948e161af952ff34fbda2dfa4ad2caf)]:
  - @pithy-sh/core@0.30.0
  - @pithy-sh/email@0.13.0
  - @pithy-sh/secrets@0.7.2
  - @pithy-sh/turnstile@0.10.2

## 0.19.1

### Patch Changes

- Updated dependencies [[`35a2f5d`](https://github.com/pithy-sh/pithy/commit/35a2f5dabe6a1280ac6a17577155bafe6983fc87), [`58b2a2e`](https://github.com/pithy-sh/pithy/commit/58b2a2e8d4fa0cf0211fcd5fff9f67e67e637463), [`6129ec7`](https://github.com/pithy-sh/pithy/commit/6129ec7ab4bb4d3c85eda1e0b8c7fdc7f1205664), [`57c5d31`](https://github.com/pithy-sh/pithy/commit/57c5d3164f9b64ae67968ee67ceed2f1cdfbcd5b), [`2ab1d46`](https://github.com/pithy-sh/pithy/commit/2ab1d46c415c5ef10c2b0406424de5dc56b38fe1)]:
  - @pithy-sh/core@0.29.0
  - @pithy-sh/email@0.12.1
  - @pithy-sh/secrets@0.7.1
  - @pithy-sh/turnstile@0.10.1

## 0.19.0

### Minor Changes

- [#1074](https://github.com/pithy-sh/pithy/pull/1074) [`615f790`](https://github.com/pithy-sh/pithy/commit/615f7904d08e30e0b4c11d195ac81191d14254b9) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker loads each capability's routes, schemas and messages on the first request that needs them, not at startup, so it starts in a fraction of the CPU and stays well inside Cloudflare's startup limit. A capability built outside the kit hands core a loader for its routes; see the capability guide.

- [#1079](https://github.com/pithy-sh/pithy/pull/1079) [`0520147`](https://github.com/pithy-sh/pithy/commit/05201479b4e0201f8b68d6333e41e0a96d526d5b) Thanks [@kingmesal](https://github.com/kingmesal)! - `auth({ handles: true })` gives each player a unique public handle, checked by the text moderator and purged with the account, and leaderboard reads return it beside each entry with `include=handle`.

### Patch Changes

- Updated dependencies [[`615f790`](https://github.com/pithy-sh/pithy/commit/615f7904d08e30e0b4c11d195ac81191d14254b9), [`0520147`](https://github.com/pithy-sh/pithy/commit/05201479b4e0201f8b68d6333e41e0a96d526d5b)]:
  - @pithy-sh/core@0.28.0
  - @pithy-sh/email@0.12.0
  - @pithy-sh/secrets@0.7.0
  - @pithy-sh/turnstile@0.10.0

## 0.18.0

### Minor Changes

- [#1075](https://github.com/pithy-sh/pithy/pull/1075) [`391b42a`](https://github.com/pithy-sh/pithy/commit/391b42a3cc2793dd9366b58ad50c105af96a0a72) Thanks [@kingmesal](https://github.com/kingmesal)! - `auth({ methods: { magicLink, emailOtp } })` turns email sign-in off, routes and all, or on in one environment only.

- [#1072](https://github.com/pithy-sh/pithy/pull/1072) [`74567f8`](https://github.com/pithy-sh/pithy/commit/74567f80ddd562412af53ec1910deb9200f06235) Thanks [@kingmesal](https://github.com/kingmesal)! - A capability may split one subject's purge into named steps, so the purge retries each feature's erase on its own.

- [#1076](https://github.com/pithy-sh/pithy/pull/1076) [`18e5615`](https://github.com/pithy-sh/pithy/commit/18e5615165b188a0171f381279e31f58a6414510) Thanks [@kingmesal](https://github.com/kingmesal)! - `requireAuth()` narrows `c.var.auth` for your own routes, and `@pithy-sh/auth` ships a helper that signs a seeded user in inside the Workers test pool.

### Patch Changes

- Updated dependencies [[`eb4e770`](https://github.com/pithy-sh/pithy/commit/eb4e770abd44b560388981e025e773b840597e7b), [`74567f8`](https://github.com/pithy-sh/pithy/commit/74567f80ddd562412af53ec1910deb9200f06235), [`29cccdf`](https://github.com/pithy-sh/pithy/commit/29cccdfa2f85a55d6216616c548069e1fb5bf708), [`d6293f6`](https://github.com/pithy-sh/pithy/commit/d6293f63802dc0414abcde48bff62bc36f41bc7c)]:
  - @pithy-sh/core@0.27.0
  - @pithy-sh/email@0.11.2
  - @pithy-sh/secrets@0.6.15
  - @pithy-sh/turnstile@0.9.3

## 0.17.1

### Patch Changes

- Updated dependencies [[`334ffe3`](https://github.com/pithy-sh/pithy/commit/334ffe39d4f28c12d6c80b40327df60f46011e50)]:
  - @pithy-sh/core@0.26.0
  - @pithy-sh/email@0.11.1
  - @pithy-sh/secrets@0.6.14
  - @pithy-sh/turnstile@0.9.2

## 0.17.0

### Minor Changes

- [#1047](https://github.com/pithy-sh/pithy/pull/1047) [`40ecd67`](https://github.com/pithy-sh/pithy/commit/40ecd67e918fd2c9cd75ebf1e852bdea52c50e0a) Thanks [@kingmesal](https://github.com/kingmesal)! - Lifecycle and session hooks receive the Worker's env, typed as your own, and waitUntil in a request, so a hook can start a Workflow or call out.

- [#1049](https://github.com/pithy-sh/pithy/pull/1049) [`928aeb1`](https://github.com/pithy-sh/pithy/commit/928aeb17d5eafba2751b902bdc6abad416cfe56e) Thanks [@kingmesal](https://github.com/kingmesal)! - An owner's `DELETE /current` shuts the organization and runs the purge Workflow, so every capability's organization purge runs and the deletion is recorded.
  
  Security: An owner's delete erased only the organization's own rows: other capabilities' organization data, such as stored files, was left behind, and no erasure record was written.

- [#1048](https://github.com/pithy-sh/pithy/pull/1048) [`95fda8d`](https://github.com/pithy-sh/pithy/commit/95fda8db84b5267d7458dd373b21bd3094470fc4) Thanks [@kingmesal](https://github.com/kingmesal)! - A restored account fires `onUserRestored`, and a restored organization fires `onOrganizationRestored`, so an app can undo what it did on deletion.

- [#1046](https://github.com/pithy-sh/pithy/pull/1046) [`0d3be61`](https://github.com/pithy-sh/pithy/commit/0d3be612809df0f37e3f40428a9aa89e2326fa73) Thanks [@kingmesal](https://github.com/kingmesal)! - A purge's retain basis can name a catalog key, so the export tells each person why their rows were kept in their own language. The kit's own bases ship in English and Spanish.

### Patch Changes

- Updated dependencies [[`928aeb1`](https://github.com/pithy-sh/pithy/commit/928aeb17d5eafba2751b902bdc6abad416cfe56e), [`0d3be61`](https://github.com/pithy-sh/pithy/commit/0d3be612809df0f37e3f40428a9aa89e2326fa73)]:
  - @pithy-sh/core@0.25.0
  - @pithy-sh/email@0.11.0
  - @pithy-sh/secrets@0.6.13
  - @pithy-sh/turnstile@0.9.1

## 0.16.0

### Minor Changes

- [#1039](https://github.com/pithy-sh/pithy/pull/1039) [`1150b02`](https://github.com/pithy-sh/pithy/commit/1150b02715a86f63a962456a44df37b7fbb31ae4) Thanks [@kingmesal](https://github.com/kingmesal)! - Auth verifies Apple App Attest, so an iOS app signs in without Turnstile.

- [#1038](https://github.com/pithy-sh/pithy/pull/1038) [`5e09159`](https://github.com/pithy-sh/pithy/commit/5e09159dd34e845573a4f555afdb4f5f01443c86) Thanks [@kingmesal](https://github.com/kingmesal)! - Auth's sign-in routes accept a native attestation in place of a Turnstile token, with a test mode for simulators and CI.

- [#1041](https://github.com/pithy-sh/pithy/pull/1041) [`8538a41`](https://github.com/pithy-sh/pithy/commit/8538a41f35ef494c999c90c675683b572eed1a4f) Thanks [@kingmesal](https://github.com/kingmesal)! - Auth verifies Google Play Integrity, so an Android app signs in without Turnstile.

- [#1040](https://github.com/pithy-sh/pithy/pull/1040) [`7c74c34`](https://github.com/pithy-sh/pithy/commit/7c74c34fce219f30fa5aa6e5e2e8e25372049770) Thanks [@kingmesal](https://github.com/kingmesal)! - The React Native app attests on iOS and Android, and names the gate's refusal instead of a bare 403.

### Patch Changes

- Updated dependencies [[`5e09159`](https://github.com/pithy-sh/pithy/commit/5e09159dd34e845573a4f555afdb4f5f01443c86), [`7c74c34`](https://github.com/pithy-sh/pithy/commit/7c74c34fce219f30fa5aa6e5e2e8e25372049770)]:
  - @pithy-sh/core@0.24.0
  - @pithy-sh/turnstile@0.9.0
  - @pithy-sh/email@0.10.7
  - @pithy-sh/secrets@0.6.12

## 0.15.3

### Patch Changes

- Updated dependencies [[`6889209`](https://github.com/pithy-sh/pithy/commit/6889209c48ef9df9e1511432fe1b070d98f57af7), [`197657e`](https://github.com/pithy-sh/pithy/commit/197657e0bf1f60f656291c6f03e70991bcc90838)]:
  - @pithy-sh/core@0.23.0
  - @pithy-sh/email@0.10.6
  - @pithy-sh/secrets@0.6.11
  - @pithy-sh/turnstile@0.8.7

## 0.15.2

### Patch Changes

- Updated dependencies [[`f981136`](https://github.com/pithy-sh/pithy/commit/f98113667b52e62adb3c87fb9afc0da20dc00719), [`684b598`](https://github.com/pithy-sh/pithy/commit/684b5988cf7f067907ca917b0aa3a160201b19cd), [`358f6c4`](https://github.com/pithy-sh/pithy/commit/358f6c425d916a3976a6dd909f930d2bbd17ec88)]:
  - @pithy-sh/core@0.22.0
  - @pithy-sh/email@0.10.5
  - @pithy-sh/secrets@0.6.10
  - @pithy-sh/turnstile@0.8.6

## 0.15.1

### Patch Changes

- [#990](https://github.com/pithy-sh/pithy/pull/990) [`dfb0986`](https://github.com/pithy-sh/pithy/commit/dfb09868bc6650779ed618f6a0837e92134de907) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add` writes the test bindings a capability needs, so the first Workers test after `pithy add secrets` passes.
- Updated dependencies [[`dfb0986`](https://github.com/pithy-sh/pithy/commit/dfb09868bc6650779ed618f6a0837e92134de907), [`5504976`](https://github.com/pithy-sh/pithy/commit/5504976482aeaea000fa212524f0353a27310da1), [`95d7e43`](https://github.com/pithy-sh/pithy/commit/95d7e43fc18408e915e57d3f7512b0d7af56abe4)]:
  - @pithy-sh/core@0.21.0
  - @pithy-sh/secrets@0.6.9
  - @pithy-sh/email@0.10.4
  - @pithy-sh/turnstile@0.8.5

## 0.15.0

### Minor Changes

- [#969](https://github.com/pithy-sh/pithy/pull/969) [`8193d4f`](https://github.com/pithy-sh/pithy/commit/8193d4f7a5ef0d5294f7b639f0d289dcd35dc050) Thanks [@kingmesal](https://github.com/kingmesal)! - requireRecentSignIn gates an app route on a sign-in within the window it names, and refuses with one code every client can handle.

### Patch Changes

- [#974](https://github.com/pithy-sh/pithy/pull/974) [`1e0bcfc`](https://github.com/pithy-sh/pithy/commit/1e0bcfcb76db5647bf9336d587974c1a957f5e6e) Thanks [@kingmesal](https://github.com/kingmesal)! - `prepareScopedBackend` drops an app's tables children first, so a table that references two others no longer breaks the next test.
- Updated dependencies [[`9890353`](https://github.com/pithy-sh/pithy/commit/98903531e255a9a5050d8a74983f9c6fd07c2791), [`8193d4f`](https://github.com/pithy-sh/pithy/commit/8193d4f7a5ef0d5294f7b639f0d289dcd35dc050)]:
  - @pithy-sh/core@0.20.0
  - @pithy-sh/email@0.10.2
  - @pithy-sh/secrets@0.6.8
  - @pithy-sh/turnstile@0.8.4

## 0.14.1

### Patch Changes

- Updated dependencies [[`bc72a45`](https://github.com/pithy-sh/pithy/commit/bc72a45f5ea7119daa21b8d27aa15fbc454d23a3), [`f48bc27`](https://github.com/pithy-sh/pithy/commit/f48bc27b3c00462a0dbd0b071fbe088e5ff38381)]:
  - @pithy-sh/core@0.19.0
  - @pithy-sh/email@0.10.1
  - @pithy-sh/secrets@0.6.7
  - @pithy-sh/turnstile@0.8.3

## 0.14.0

### Minor Changes

- [#940](https://github.com/pithy-sh/pithy/pull/940) [`7225148`](https://github.com/pithy-sh/pithy/commit/72251485c7be6669f3eabd96882d9ad75ebc17e3) Thanks [@kingmesal](https://github.com/kingmesal)! - Searching the users or the support inbox, and the reason an operator gives for a user export or an invitation listing, now travel in a POST body, never a URL, so nothing a person types lands in a request log. The user listing refuses the old `?search=`, and the GET forms of the inbox search, the export and the invitation listing are gone. Run `pithy dashboard connect` from this CLI or newer: an older one reads the new POST reads as writes and leaves their scopes out of the default grant.
  
  Security: A search term typed into the users or support search on the control plane, often a person's email address, and the free-text reason given for a user export or an invitation listing, were written to the customer's request logs, Workers observability and any proxy in between as query parameters.

### Patch Changes

- Updated dependencies [[`ba1da3c`](https://github.com/pithy-sh/pithy/commit/ba1da3c323707f52d04831399685167df4be61ab), [`c286341`](https://github.com/pithy-sh/pithy/commit/c28634177e572427971b44afde974c5ebdb27ac1), [`7225148`](https://github.com/pithy-sh/pithy/commit/72251485c7be6669f3eabd96882d9ad75ebc17e3)]:
  - @pithy-sh/core@0.18.0
  - @pithy-sh/email@0.10.0
  - @pithy-sh/secrets@0.6.6
  - @pithy-sh/turnstile@0.8.2

## 0.13.0

### Minor Changes

- [#931](https://github.com/pithy-sh/pithy/pull/931) [`5903449`](https://github.com/pithy-sh/pithy/commit/59034492338eabacb174ba022f30387ccbf342ee) Thanks [@kingmesal](https://github.com/kingmesal)! - Admin lists filter by state, type, template, category, action prefix and more on the server.

### Patch Changes

- Updated dependencies [[`5903449`](https://github.com/pithy-sh/pithy/commit/59034492338eabacb174ba022f30387ccbf342ee), [`d76c6c7`](https://github.com/pithy-sh/pithy/commit/d76c6c707813f114ffd6b51b7283401cfcfd3d85), [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7), [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7), [`46fa66b`](https://github.com/pithy-sh/pithy/commit/46fa66bebccd5992912f37a55e24b61e6b88923a)]:
  - @pithy-sh/email@0.9.0
  - @pithy-sh/core@0.17.0
  - @pithy-sh/secrets@0.6.5
  - @pithy-sh/turnstile@0.8.1

## 0.12.2

### Patch Changes

- Updated dependencies [[`6a5d5ef`](https://github.com/pithy-sh/pithy/commit/6a5d5ef729b693894e8cc09e298439364bb15cd9)]:
  - @pithy-sh/core@0.16.0
  - @pithy-sh/turnstile@0.8.0
  - @pithy-sh/email@0.8.2
  - @pithy-sh/secrets@0.6.4

## 0.12.1

### Patch Changes

- Updated dependencies [[`95122de`](https://github.com/pithy-sh/pithy/commit/95122dee96200ae3c01dffa2d6959be63efe01a1)]:
  - @pithy-sh/core@0.15.0
  - @pithy-sh/email@0.8.1
  - @pithy-sh/secrets@0.6.3
  - @pithy-sh/turnstile@0.7.1

## 0.12.0

### Minor Changes

- [#863](https://github.com/pithy-sh/pithy/pull/863) [`a0330f0`](https://github.com/pithy-sh/pithy/commit/a0330f072bba28704301326f0b605e76a2fe6278) Thanks [@kingmesal](https://github.com/kingmesal)! - Your app can now expose an MCP endpoint of its own, so your users' agents reach exactly the routes their role allows — authorized as the person they act for, with nothing new to gate.

- [#835](https://github.com/pithy-sh/pithy/pull/835) [`5009bd7`](https://github.com/pithy-sh/pithy/commit/5009bd788122893ecd60a49968c6bb73ab4d7257) Thanks [@kingmesal](https://github.com/kingmesal)! - A management client can see every sign-in link and code your app sent, whether it was used, expired or is still waiting, and the mail that carried it.

- [#858](https://github.com/pithy-sh/pithy/pull/858) [`7a1664c`](https://github.com/pithy-sh/pithy/commit/7a1664c445e6f84fc5ab55c1b30c8ec2e73fe426) Thanks [@kingmesal](https://github.com/kingmesal)! - Record consent the way a regulator asks to see it, from a checkbox to a signed authorization with its exact document and expiry, for visitors and accounts alike, and email's tracking and marketing mail follow it automatically.

- [#856](https://github.com/pithy-sh/pithy/pull/856) [`df62262`](https://github.com/pithy-sh/pithy/commit/df622624dac2ad6b004b9e0d429ff1e701db3902) Thanks [@kingmesal](https://github.com/kingmesal)! - Prove every erasure: for one person or one organization, or every purge in a period, what was erased, what was kept and why, and the audit events that show it.

- [#876](https://github.com/pithy-sh/pithy/pull/876) [`3a456ed`](https://github.com/pithy-sh/pithy/commit/3a456ed706627141ccfe270da09bcea0299e724d) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add mcp` composes the agent endpoint, and `pithy add --list` shows it.

- [#875](https://github.com/pithy-sh/pithy/pull/875) [`88a0ce9`](https://github.com/pithy-sh/pithy/commit/88a0ce99a5c9f01953ff94d03e3b9fd4ee3be12d) Thanks [@kingmesal](https://github.com/kingmesal)! - The agent endpoint accepts a Client ID Metadata Document, the registration the MCP spec now prefers, and still takes dynamic registration from older clients.

- [#867](https://github.com/pithy-sh/pithy/pull/867) [`2ca1808`](https://github.com/pithy-sh/pithy/commit/2ca18087e6ceba9cd4cc922df79559f4643f139e) Thanks [@kingmesal](https://github.com/kingmesal)! - Every MCP tool call against your app now writes an audit event — who, which tool, and what came of it — so an agent acting in your system leaves the same trail a person does.

- [#833](https://github.com/pithy-sh/pithy/pull/833) [`d65be83`](https://github.com/pithy-sh/pithy/commit/d65be83e4951516bafacabe9204579ff6c747cb1) Thanks [@kingmesal](https://github.com/kingmesal)! - A management client can preview who an organization's suspension or deletion would reach, member by member, before it runs, and sees whether each user is active, suspended or deleted.

- [#843](https://github.com/pithy-sh/pithy/pull/843) [`13f8764`](https://github.com/pithy-sh/pithy/commit/13f876492403babf162d46207503832d4f61fb59) Thanks [@kingmesal](https://github.com/kingmesal)! - Every capability that holds rows about a person now erases them on a purge and answers for them in an export, or says it keeps them and why.

- [#864](https://github.com/pithy-sh/pithy/pull/864) [`6521c97`](https://github.com/pithy-sh/pithy/commit/6521c97975d328dd2fd023e0a378e934348ea4ce) Thanks [@kingmesal](https://github.com/kingmesal)! - Your record of processing activities, the GDPR Article 30 document, now comes from your Worker: every purpose, the data it uses, its legal basis, who receives it, and how long it's kept.

- [#879](https://github.com/pithy-sh/pithy/pull/879) [`3bf6b34`](https://github.com/pithy-sh/pithy/commit/3bf6b3483ee1f6cbf1b8e9cd96f57a557b336ca1) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy ui add react-native` gives an Expo app the kit's screens, session and checkout on iOS, Android and the web, from one codebase.

- [#862](https://github.com/pithy-sh/pithy/pull/862) [`10eb7b1`](https://github.com/pithy-sh/pithy/commit/10eb7b1d5e1c61efbce076a31abd3f77021d59a7) Thanks [@kingmesal](https://github.com/kingmesal)! - Declare how long everything is kept in one place (deleted accounts, the audit trail, each class of personal data), and place a legal hold that stops every purge touching it until it's released.

### Patch Changes

- [#868](https://github.com/pithy-sh/pithy/pull/868) [`4308d78`](https://github.com/pithy-sh/pithy/commit/4308d78535533b02f25847f5fb46d1b84968605a) Thanks [@kingmesal](https://github.com/kingmesal)! - The credential helper now takes an API key as documented, and the artifacts docs state, from a live test, what revoking every token reaches. Revoking one token through the control plane that the kit minted and that is already revoked or expired now answers `revoked: 0` rather than a 404.

- [#881](https://github.com/pithy-sh/pithy/pull/881) [`b0bccd8`](https://github.com/pithy-sh/pithy/commit/b0bccd8fbfae8cc5750013341bc102f99afc57fa) Thanks [@kingmesal](https://github.com/kingmesal)! - The OpenAPI `bearer` scheme now names the session token the kit's routes accept, not the access token they refuse.

- [#855](https://github.com/pithy-sh/pithy/pull/855) [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy` now ships an MCP server, so an agent can administer your Pithy application through the same scoped, audited control-plane seam the dashboard uses, with its tools discovered from what your Worker composes, on your machine with its own key or in CI with no key at all.

- [#844](https://github.com/pithy-sh/pithy/pull/844) [`6d21a56`](https://github.com/pithy-sh/pithy/commit/6d21a5653c1250a85f855a3862ca3ba86f7367cf) Thanks [@kingmesal](https://github.com/kingmesal)! - A management client can read a player's ratings and recalculate or reset one, with a reason and an audit event.

- [#855](https://github.com/pithy-sh/pithy/pull/855) [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45) Thanks [@kingmesal](https://github.com/kingmesal)! - Every control-plane scope now says what kind of operation it is, so a management client can cap what an agent is granted, and a management client or `pithy dashboard connections --principal` can find and revoke everything one person authorized.

- [#845](https://github.com/pithy-sh/pithy/pull/845) [`d26de8e`](https://github.com/pithy-sh/pithy/commit/d26de8e9f81a3ea90ee9284bff5c84d796677248) Thanks [@kingmesal](https://github.com/kingmesal)! - Assign a support thread to someone, filter the inbox by who owns it, and see who else has a thread open before you reply.

- [#895](https://github.com/pithy-sh/pithy/pull/895) [`c81c509`](https://github.com/pithy-sh/pithy/commit/c81c50993111a288bb602f64311996edf47353c8) Thanks [@kingmesal](https://github.com/kingmesal)! - The sign-in gate reads the Turnstile token where `turnstile({ token })` says. A token sent in a configured header no longer refuses every sign-in.
- Updated dependencies [[`a0330f0`](https://github.com/pithy-sh/pithy/commit/a0330f072bba28704301326f0b605e76a2fe6278), [`aa818f4`](https://github.com/pithy-sh/pithy/commit/aa818f4aac8ef6df09a074ff14b7dfc839606694), [`0eb6eab`](https://github.com/pithy-sh/pithy/commit/0eb6eab0df433d420cd95e0d27f0be4a6ec7c582), [`24b1744`](https://github.com/pithy-sh/pithy/commit/24b17441d5dc9e75e123bf2da631aa8e657f1e0e), [`b0bccd8`](https://github.com/pithy-sh/pithy/commit/b0bccd8fbfae8cc5750013341bc102f99afc57fa), [`7a1664c`](https://github.com/pithy-sh/pithy/commit/7a1664c445e6f84fc5ab55c1b30c8ec2e73fe426), [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45), [`204b5d5`](https://github.com/pithy-sh/pithy/commit/204b5d5a8f7a901a65a83eaecc6303196709fcdc), [`f04d818`](https://github.com/pithy-sh/pithy/commit/f04d818b2e498ddfc1b44eac707c51e7044634fb), [`df62262`](https://github.com/pithy-sh/pithy/commit/df622624dac2ad6b004b9e0d429ff1e701db3902), [`feb73e7`](https://github.com/pithy-sh/pithy/commit/feb73e7a55abe40485a689b5904430821e56f0c3), [`26bf2fe`](https://github.com/pithy-sh/pithy/commit/26bf2fed4e26b6c76d60f6c506c41e64ecbf6e0b), [`3a456ed`](https://github.com/pithy-sh/pithy/commit/3a456ed706627141ccfe270da09bcea0299e724d), [`2ca1808`](https://github.com/pithy-sh/pithy/commit/2ca18087e6ceba9cd4cc922df79559f4643f139e), [`97f7306`](https://github.com/pithy-sh/pithy/commit/97f73068fe9db8f2507590ac7c4fe7ef6b9dd16d), [`a51af92`](https://github.com/pithy-sh/pithy/commit/a51af92658b7dd8e3d2c6ef503d1647118240c78), [`13f8764`](https://github.com/pithy-sh/pithy/commit/13f876492403babf162d46207503832d4f61fb59), [`8c0081b`](https://github.com/pithy-sh/pithy/commit/8c0081be974673196052fadc7de1b455bb1bb523), [`6521c97`](https://github.com/pithy-sh/pithy/commit/6521c97975d328dd2fd023e0a378e934348ea4ce), [`3bf6b34`](https://github.com/pithy-sh/pithy/commit/3bf6b3483ee1f6cbf1b8e9cd96f57a557b336ca1), [`10eb7b1`](https://github.com/pithy-sh/pithy/commit/10eb7b1d5e1c61efbce076a31abd3f77021d59a7), [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45), [`1fcd6fb`](https://github.com/pithy-sh/pithy/commit/1fcd6fbae42500854f325c230ae5ea5c71813728)]:
  - @pithy-sh/core@0.14.0
  - @pithy-sh/email@0.8.0
  - @pithy-sh/secrets@0.6.2
  - @pithy-sh/turnstile@0.7.0

## 0.11.0

### Minor Changes

- [#808](https://github.com/pithy-sh/pithy/pull/808) [`b9d0453`](https://github.com/pithy-sh/pithy/commit/b9d0453e25c61d80eece0d8a08ac9d25c8bbadea) Thanks [@kingmesal](https://github.com/kingmesal)! - Delete a user the way you meant to: soft with a 30-day window and a restore, or hard when you mean it. Users can delete their own account, every capability erases its own rows, and an export answers an access request before any of it happens.

- [#809](https://github.com/pithy-sh/pithy/pull/809) [`4ea8960`](https://github.com/pithy-sh/pithy/commit/4ea8960e54418748aea3ac5864ec61c7573ce4a3) Thanks [@kingmesal](https://github.com/kingmesal)! - Suspend, reinstate or delete an organization, with the same window and restore a user gets. A member of other organizations keeps those: the suspended one simply stops being theirs.

- [#806](https://github.com/pithy-sh/pithy/pull/806) [`b576f58`](https://github.com/pithy-sh/pithy/commit/b576f58fcda3962faeae75ec04ec37f8c1947f41) Thanks [@kingmesal](https://github.com/kingmesal)! - Suspend a user and reinstate them, with a recorded reason. Their sessions end, sign-in is refused, and the trail says who did it.

### Patch Changes

- Updated dependencies [[`b9d0453`](https://github.com/pithy-sh/pithy/commit/b9d0453e25c61d80eece0d8a08ac9d25c8bbadea), [`4ea8960`](https://github.com/pithy-sh/pithy/commit/4ea8960e54418748aea3ac5864ec61c7573ce4a3), [`afe98cc`](https://github.com/pithy-sh/pithy/commit/afe98cc0686356fe7b5267cbc39ca452df0242b6), [`b576f58`](https://github.com/pithy-sh/pithy/commit/b576f58fcda3962faeae75ec04ec37f8c1947f41)]:
  - @pithy-sh/core@0.13.0
  - @pithy-sh/email@0.7.0
  - @pithy-sh/secrets@0.6.1
  - @pithy-sh/turnstile@0.6.1

## 0.10.0

### Minor Changes

- [#800](https://github.com/pithy-sh/pithy/pull/800) [`69b84a8`](https://github.com/pithy-sh/pithy/commit/69b84a8d9b9016969ff317825e398a739fb525c3) Thanks [@kingmesal](https://github.com/kingmesal)! - An account can be suspended or deleted, and the kit enforces it: two error codes a client can render, scoped control-plane grants, a recorded history, and the screens and mail to match.

- [#799](https://github.com/pithy-sh/pithy/pull/799) [`1b2b263`](https://github.com/pithy-sh/pithy/commit/1b2b2631fecd61533f1a668631131444de3700fc) Thanks [@kingmesal](https://github.com/kingmesal)! - Sign in with Microsoft — work, school, or personal accounts, optional per app. Entra ID cannot vouch for an email it did not verify, so Pithy verifies it before linking.

- [#803](https://github.com/pithy-sh/pithy/pull/803) [`fc57559`](https://github.com/pithy-sh/pithy/commit/fc5755924da66f7b01c818084d21ff91ae10602c) Thanks [@kingmesal](https://github.com/kingmesal)! - Mark a field `pii`, `phi`, `secret`, or `pci` and it can no longer reach a log, an audit record, or an error detail — the call stops compiling, and `redact` gives you the masked view instead. Declare your classes with `pithy privacy enable` and `console` closes, deploys refuse to ship past it, and your control plane reports exactly which schemas and fields hold what — derived from the running code, so unmarking a field is a change leadership can see. `pithy privacy scan` suggests what to mark. It never decides for you.

### Patch Changes

- Updated dependencies [[`69b84a8`](https://github.com/pithy-sh/pithy/commit/69b84a8d9b9016969ff317825e398a739fb525c3), [`2ec361e`](https://github.com/pithy-sh/pithy/commit/2ec361e9ab36d3f9a2907e0d5ca14d78914e3d3b), [`fc57559`](https://github.com/pithy-sh/pithy/commit/fc5755924da66f7b01c818084d21ff91ae10602c)]:
  - @pithy-sh/core@0.12.0
  - @pithy-sh/email@0.6.0
  - @pithy-sh/secrets@0.6.0
  - @pithy-sh/turnstile@0.6.0

## 0.9.0

### Minor Changes

- [#778](https://github.com/pithy-sh/pithy/pull/778) [`68bc375`](https://github.com/pithy-sh/pithy/commit/68bc3754d340acfd495fb8bd28466c27fd5ed1ba) Thanks [@kingmesal](https://github.com/kingmesal)! - Server-authoritative writes work. Supply `resolveScopes` and the leaderboard, rating and ledger gates finally have something to check — they have refused every caller since they shipped. Reach the seam over a service binding and there is no credential to steal; over mTLS and the edge refuses a caller without a certificate; anywhere else with a short-lived token bound to your own origin.

- [#783](https://github.com/pithy-sh/pithy/pull/783) [`61a99b9`](https://github.com/pithy-sh/pithy/commit/61a99b9457abaf150a4b0603b1ce597d1a72f489) Thanks [@kingmesal](https://github.com/kingmesal)! - A secret that declares how often it rotates now rotates on that schedule, and retires its old version only once nothing still needs it.

### Patch Changes

- [#793](https://github.com/pithy-sh/pithy/pull/793) [`b7877ad`](https://github.com/pithy-sh/pithy/commit/b7877ad4ea39c579f775c53a77b08b3c333c5594) Thanks [@kingmesal](https://github.com/kingmesal)! - Sign-in works again on the Better Auth a fresh install resolves, and the kit now requires Better Auth 1.7.11, past a critical account-takeover fix. A new migration relaxes the account `issuer` column that Better Auth 1.7.3 stopped writing. Magic Links and OAuth sign-ins started before the upgrade must be restarted. A social sign-in that fails to attach the provider to an existing account now redirects with `provider_sign_in_refused`, like the other refusals the user table decides.
  
  Security: The kit's `better-auth` range admitted versions with GHSA-965c-763c-88jm, a critical flaw that let anyone who knew a user's email sign in as them through Magic Link on any deployment with a social provider configured. Separately, `unable_to_link_account` reached the browser on the social callback only when an account already existed at the address, so a failed account write answered the same question the collapsed codes do. It is collapsed now.
- Updated dependencies [[`27d8d53`](https://github.com/pithy-sh/pithy/commit/27d8d5376b755f91496df325815f3239716e4de7), [`68bc375`](https://github.com/pithy-sh/pithy/commit/68bc3754d340acfd495fb8bd28466c27fd5ed1ba), [`5a8fc16`](https://github.com/pithy-sh/pithy/commit/5a8fc166fdfdc0c8a7b157a9b7f76fab2fcee7e6), [`e7f84b3`](https://github.com/pithy-sh/pithy/commit/e7f84b35d35c2cab5fbd9429e23bbf9ca6fd3bf7), [`dcb2d74`](https://github.com/pithy-sh/pithy/commit/dcb2d74b58a0ec7a6ca706b2608839d10d686862), [`f0a13c6`](https://github.com/pithy-sh/pithy/commit/f0a13c65956bf8f58e91c7751362bbcd5c57db04), [`6978c6d`](https://github.com/pithy-sh/pithy/commit/6978c6d10dc231a6f0b9fe114902433bc209f031), [`8b9c185`](https://github.com/pithy-sh/pithy/commit/8b9c185a6a9ca6f4a0cbfcdb89632cd0091fc65e), [`1c9c17d`](https://github.com/pithy-sh/pithy/commit/1c9c17d41cb1661cb86b5ad392bad70f5d786caf), [`fc5ccac`](https://github.com/pithy-sh/pithy/commit/fc5ccac1e8d19689216c8b97db9624bd0e5b6203), [`ae158a1`](https://github.com/pithy-sh/pithy/commit/ae158a1e3103577de9f9e3fb55d7727b4851ef54), [`61a99b9`](https://github.com/pithy-sh/pithy/commit/61a99b9457abaf150a4b0603b1ce597d1a72f489), [`e75c46c`](https://github.com/pithy-sh/pithy/commit/e75c46c5cea94b8f9175a68b5027324ba89a8155), [`1f6517f`](https://github.com/pithy-sh/pithy/commit/1f6517f82c431a61edbe05c46ebb2397fd529dd6), [`1fd60e4`](https://github.com/pithy-sh/pithy/commit/1fd60e43b8dc6947e1e12551981924725894f303), [`30c0c5a`](https://github.com/pithy-sh/pithy/commit/30c0c5ab52e89c535f4dd92d64a66320850480b8), [`e79ccba`](https://github.com/pithy-sh/pithy/commit/e79ccbab8a85dc3b51d0ffd13a082563aa548c9b)]:
  - @pithy-sh/core@0.11.0
  - @pithy-sh/email@0.5.0
  - @pithy-sh/secrets@0.5.0
  - @pithy-sh/turnstile@0.5.0

## 0.8.0

### Minor Changes

- [#740](https://github.com/pithy-sh/pithy/pull/740) [`2a4e096`](https://github.com/pithy-sh/pithy/commit/2a4e0960fc4d6417f12de30a6b8fe6b7920d16c7) Thanks [@kingmesal](https://github.com/kingmesal)! - Pithy can be built on by an agent team. `/plugin install pithy@pithy` adds one to Claude Code, a server, a web client, a mobile client and a runner, each on the model you choose, and when it finds something the kit cannot do, it files the issue. Every route now has a published OpenAPI contract, so a client in any language calls Pithy the same way.

### Patch Changes

- [#716](https://github.com/pithy-sh/pithy/pull/716) [`add483b`](https://github.com/pithy-sh/pithy/commit/add483bca549b18ff370f69c7b4308e4fd725727) Thanks [@kingmesal](https://github.com/kingmesal)! - Every command an error or a report names now runs as written, and every `provision --json` ends in one outcome.
  
  One builder, checked against the CLI's own command catalog, spells every `pithy` command an error, a report or a `fix` names: it names the Worker by its `apps/` directory, carries `--with-prerequisites` and the `--set` an option with no default needs, keeps the flags and values a rerun was given — `--json` included, and a caller's value shell-quoted exactly as it was passed, never refused as a placeholder — and never hands over a destructive or production command as a `fix` — that is said as a person's decision instead. A project with no Worker is told to create one first rather than handed a `pithy add` it would refuse.
  
  `pithy secrets provision` provisions every environment, production included, so it is never a `fix` either. `pithy doctor --json` gives `secretBindings.missing[].fix` as `null` for a value the kit composes, and `provision --json` carries `pendingSecretsRemedy` as that decision rather than as a command to run.
  
  `email`, `media`, `payments`, `storage`, `support` and `testers` `provision --json` now end in one outcome. A run that provisioned no environment writes only its error line, on stderr, and exits 3. Stdout is empty, where it used to carry a report. A run that went ahead writes only its report, and the report now carries `exitCode`. A script that read the report after an all-skipped run reads the error line instead.
- Updated dependencies [[`831e3f4`](https://github.com/pithy-sh/pithy/commit/831e3f4cf5e336094bf8f24ef74506bfda5f0282), [`2bcc71a`](https://github.com/pithy-sh/pithy/commit/2bcc71a229e96536a734e9db12ea901d58abbbc4), [`2a4e096`](https://github.com/pithy-sh/pithy/commit/2a4e0960fc4d6417f12de30a6b8fe6b7920d16c7), [`63dab50`](https://github.com/pithy-sh/pithy/commit/63dab50808d8a18a75bc281e4867e3c78b446bfb), [`c91dfae`](https://github.com/pithy-sh/pithy/commit/c91dfae2a3674835e5f222ac34f32d8976371fef), [`add483b`](https://github.com/pithy-sh/pithy/commit/add483bca549b18ff370f69c7b4308e4fd725727), [`c9606a3`](https://github.com/pithy-sh/pithy/commit/c9606a3bfbc2924a2530470e6676547ffabd8669)]:
  - @pithy-sh/core@0.10.0
  - @pithy-sh/secrets@0.4.0
  - @pithy-sh/email@0.4.0
  - @pithy-sh/turnstile@0.4.3

## 0.7.0

### Minor Changes

- [#669](https://github.com/pithy-sh/pithy/pull/669) [`5a9588d`](https://github.com/pithy-sh/pithy/commit/5a9588db35a3c9bcb023f0065cec268238794f9a) Thanks [@kingmesal](https://github.com/kingmesal)! - Every user your seed creates now has a dev login. Press `l` in `pithy dev` and pick who to be.
  
  `pithy seed` minted one claim. `logs/dev-login.json` held a single login, named by a per-machine `dev.json`, and `l` opened a browser as that one user. The seed creates more users than that, and every one of them is somebody you might need to be: to see what a second member sees, to check a screen that renders differently for the account that owns a row, to reproduce what a tester hit. Being any of them meant reseeding first or minting a claim by hand — slow enough that people stop doing it, so the screens only one user can reach stop getting looked at.
  
  The artifact is now a record keyed by `userId`, with one entry per seeded auth user. The source is the seeded rows, so an adopter's own seed set yields an adopter's own users, however many that is; the canonical cast is only what `seed.includeExamples` adds to them.
  
  `l` scales with how many there are. One identity opens straight away, exactly as before. Two to nine are numbered and one keypress picks. Ten or more get a filterable prompt, because there is no tenth digit to bind. Expiry applies per entry, so a stale claim drops one name out of the picker and leaves the rest working — where it used to be the only claim and took the feature down with it.
  
  `pithy dev --json` gains an `identities` array: `userId`, `email` and `expiresAt` per entry, and **no claim, ever**. That is the surface a script selects against; signing in stays the browser's half.
  
  **Minting N claims costs nothing a single claim did not.** A claim is a signature over a user id and an expiry — no extra seeded rows, a few hundred bytes each. The three properties that made one acceptable are what make many acceptable, and all three still hold: `logs/` is gitignored by the starter template, the artifact is written `0600`, and a symlink at the target is refused rather than followed.
  
  `dev.json` keeps its job as the per-machine opt-in, and the `user` key is what carries it — not the file's existence. That file has other tenants: `pithy dev` writes bootstrap `.dev.vars` values into it, with no `user` and no interest in signing anybody in, so treating its presence as consent would mint a live claim for every seeded user on a machine where nobody asked for a dev login. With the key there, everybody gets a claim and the named user is offered first. A name this run does not seed still fails, listing the users it does.
  
  **Nothing migrates.** The single-entry file this replaces has strings where an entry belongs, so it does not parse, and every reader already answers "no dev login" to a file that does not. The banner stays quiet until the next `pithy seed`, which is the whole plan for an artifact that is gitignored and regenerated.

### Patch Changes

- Updated dependencies [[`5a9588d`](https://github.com/pithy-sh/pithy/commit/5a9588db35a3c9bcb023f0065cec268238794f9a), [`53b2ec9`](https://github.com/pithy-sh/pithy/commit/53b2ec9cd66f7c54d7d3df82d18c9d41d6cb70f1)]:
  - @pithy-sh/core@0.9.0
  - @pithy-sh/email@0.3.11
  - @pithy-sh/secrets@0.3.2
  - @pithy-sh/turnstile@0.4.2

## 0.6.7

### Patch Changes

- Updated dependencies [[`b9c624f`](https://github.com/pithy-sh/pithy/commit/b9c624fa227f23dbc97545a03544ef1af5bba182)]:
  - @pithy-sh/core@0.8.0
  - @pithy-sh/email@0.3.10
  - @pithy-sh/secrets@0.3.1
  - @pithy-sh/turnstile@0.4.1

## 0.6.6

### Patch Changes

- Updated dependencies [[`2fa6d65`](https://github.com/pithy-sh/pithy/commit/2fa6d659c87298db4de20afe0e5abf08c081b784)]:
  - @pithy-sh/turnstile@0.4.0

## 0.6.5

### Patch Changes

- Updated dependencies [[`aa8b18a`](https://github.com/pithy-sh/pithy/commit/aa8b18a99f9cb17486d34880e83c9b874f6c202d)]:
  - @pithy-sh/secrets@0.3.0
  - @pithy-sh/email@0.3.9
  - @pithy-sh/turnstile@0.3.2

## 0.6.4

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

## 0.6.3

### Patch Changes

- [#630](https://github.com/pithy-sh/pithy/pull/630) [`11456e4`](https://github.com/pithy-sh/pithy/commit/11456e4004283ab5b2ee266bce2ee7520631d960) Thanks [@kingmesal](https://github.com/kingmesal)! - Attaching and detaching a social provider are both recorded, and recorded when they happen. The trail carried `auth/oauth_linked` at `/link-social` — the moment the provider redirect is *minted*, before the person has seen a consent screen — so abandoning that screen, a provider refusing, or the freshness gate rejecting the link all wrote a success row for a link that never existed. Detaching one wrote nothing at all: there was no `auth/oauth_unlinked` code and nothing on `/unlink-account` emitted, so a provider was removed and the trail was silent. Between the two, "which providers can sign in as this account today, and when did that change" was unanswerable from the record that exists to answer it.
  
  Security: the audit trail recorded provider links that never happened and recorded no removals at all, so the record of which providers could sign in as an account was wrong in both directions; a refused request was also written as `outcome: "success"`, and an account removal driven by an operator was attributed to the account's owner, with the operator's IP.
  
  Both events now come from the account row rather than from an endpoint. Better Auth reaches that row from four directions — `/callback/:id` on a first social sign-up and on a link, the OAuth linking path, `/unlink-account`, and the cascade that drops every account when a user is deleted — and all of them pass through the `account` database hooks, so one pair of hooks covers what four endpoint wirings would have had to enumerate and keep current. It is the seam the session-revoked hook already used, applied to the other table: a handler wired to one endpoint misses the others, and the row is what the fact is keyed by. An abandoned link now emits nothing, because nothing happened.
  
  Neither row carries a token. The hook payload holds the provider's access, refresh and id tokens beside the three columns the event needs, so the emitter parses it into a named Zod object first — the strip is the guard, not a rule somebody has to remember, and no later edit spreading "the account" into `metadata` can leak one. A row carries the provider slug, the account row id and the user; the provider-asserted email is not stored on that row and does not start being stored now. A `credential` row is not an OAuth link and emits neither event.
  
  An event's actor is whoever caused it, which is not the account it concerns. The `delete.after` hook fires on *every* removal, the user-deletion cascade included, so attributing the row to the account's owner said that person had detached their own providers — from whatever address the operator deleting them was calling from, since the request headers in scope were the operator's. A trail that misattributes an actor is worse than one that is silent, because it reads as evidence. There are three cases and only three, and they are about the caller rather than about the cascade: an authenticated caller is `user` and is named; a request holding no session (a first social sign-up completing at `/callback/:id`, a server-to-server call) is `anonymous`; nobody calling at all is `system`, with no actor id and no address borrowed to stand in for one. Whose link it was is a different question and rides in `metadata.userId`, so the two are free to disagree. Every shape is driven through `internalAdapter.deleteUser` rather than described in a docblock.
  
  A first social sign-up writes `auth/oauth_linked`, and that is a deliberate reversal of the rule the endpoint wiring carried. That rule — "mapping it here would mislabel every first sign-up as a link" — was true of a *path*, which cannot tell a sign-up from a link. From the row it stops mattering: the event claims a provider can now sign in as this user, and a first social sign-up is exactly when that becomes true. It is pinned by a test, so the next reader finds a decision rather than an absence.
  
  Two concurrent unlinks of one account record one removal. Better Auth's `deleteWithHooks` reads the row, deletes it, then runs `delete.after` gated on the row it *read* rather than on a row it removed, so both callers reached the hook. The claim is now the delete itself — issued in `delete.before`, where SQLite serializes the two statements and exactly one reports a removed row — and only that caller emits.
  
  **A refused request is never recorded as a success.** `GET /auth/token` with no credential answered 401 and wrote `auth/token_refresh outcome=success`; `POST /email-otp/send-verification-otp` with an invalid address answered 400 and wrote `auth/otp_sent outcome=success`. One cause, not two: Better Auth catches an endpoint's `APIError` into a result and runs the endpoint `after` hooks over it anyway (`api/dispatch.mjs`), so from the hook a refusal is indistinguishable from a request that worked. Every audited path was exposed, not the two that happened to be probed — so the fix is `emitAfterRequest` reading `ctx.context.returned`, and a refusal now writes `denied`, which is first-class in the audit schema and is the row an abuse count is made of. The gate walks the path table as a whole: a fifth entry added tomorrow is covered the day it lands.
  
  `POST /sign-out` with no session is the same defect in its quieter form. It answers `200 {"success":true}` whether or not it found a session to delete, so an expired cookie, a bearer token (which it does not read) or a bare `curl` each wrote a sign-out that signed nobody out. The endpoint was not lying; the event was. Each audited path now declares what must be observably true for its action to have happened, and `/sign-out`'s is a session row disappearing — which also, finally, names the person it was about, since that endpoint declares no session middleware and had been recording every real sign-out as `anonymous`.
  
  **A non-2xx is sufficient evidence of a refusal and is nowhere near necessary**, and reading the status alone left one path still lying. `POST /email-otp/send-verification-otp` declines to send and answers `200 {"success":true}`: Better Auth drops the verification row and returns success rather than confirm that an address is registered, and the kit's own `sendVerificationOTP` returns without queuing anything for any `type` but `sign-in`. Both are deliberate, neither is visible from the response, and both wrote `auth/otp_sent outcome=success` for a send that never happened. So there is no longer a path that claims its response is its own evidence: every entry in the table names something that must have *happened* — a session row gone, a message handed to the email seam, a token in the payload — and a completed response without it writes `denied`, or nothing where nothing was attempted. The entry cannot be added without naming evidence somebody knows how to observe, which is a compile error rather than a review note, and the suite walks the table rather than listing the endpoints that were probed.
  
  **The evidence was marked before the send was awaited, and the send's answer was thrown away.** `SendAuthEmail` returned `Promise<void>`, and the mark went in at the call rather than after it — so the whole of what `@pithy-sh/email` decides underneath was invisible to the two events that claim a message. Two of those decisions are live on the default composition for an unauthenticated caller. A recipient on the global suppression list has the message **withheld**: `enqueueEmail` starts nothing and marks the job row `suppressed`, and `auth/otp_sent outcome=success` was written for it. An enqueue that simply **fails** — no jobs table, no binding — throws into Better Auth's `runInBackgroundOrAwait`, which logs and lets the endpoint answer `200 {"success":true}` anyway; the queue was empty, and the row still said success.
  
  So the seam answers what happened. `SendAuthEmail` returns `queued`, `withheld` with a reason, or `failed`, the mark goes in after the await, and a throw is marked and re-thrown rather than swallowed — nothing here decides a status, it records what happened under one. Marking early had been justified by `runInBackgroundOrAwait` possibly deferring the callback past the response; it defers only when `advanced.backgroundTasks.handler` is set, which the kit never sets and an adopter cannot, so absent one it awaits and the mark still lands before the `after` hook.
  
  **A withheld message is not a failure, and the row says which it was.** A suppressed recipient is the email capability working exactly as designed, so that row is `denied` — core's word for a rule that declined to act — and carries `metadata.reason`, the capability's own suppression reason, because "suppressed" alone does not say whether the mailbox is dead, the person complained, or an operator did it by hand, and those are three different next moves. A failed enqueue is `failure`, severity `warning`, carrying a fixed reason and never the thrown error's own text: an audit row is long-lived and queryable, and a thrown message is the one value in reach that nobody has vetted. Recording a fault as a decline would send somebody hunting an abuser while a binding is missing. A queued send carries no reason at all.
  
  `SendAuthEmail` is internal, so widening it breaks nothing an adopter holds: it is produced by `makeSendAuthEmail`, consumed by the kit's own plugin callbacks, and wired from the composed email capability's `enqueue` — `AuthWiring.enqueueEmail` is filled by `compose`, never by hand — and it is not in the package entry. `undispatched` counts as a send, deliberately: the job row exists and the scheduler drains it once a host is deployed, so the deployment gap is the email capability's own thing to report rather than a decline in a column an abuse count is read from.
  
  **The enumeration guard survives the audit trail knowing better.** That endpoint answers 200 so a caller cannot tell a registered address from a stranger's, and none of this changes what the caller is told: the emitter is an `after` hook that writes a row and returns, and the row names an action, an outcome, an actor and an ip, never an address. The acceptance drives a registered and an unregistered address through the same configuration and asserts the two responses are identical in status, in every header, in the body and in its byte length, while the trail records a send and a decline — and it does the same for a suppressed address against a sending one, which is the pair the new answers are able to separate.
  
  Two docblocks said the opposite of what the code does, and are corrected against the behavior rather than trimmed. `deleteWithHooks` resolves its context from `getCurrentAuthContext()`, which is async-scoped to the dispatch — so a user-deletion cascade reached through an endpoint carries that endpoint's session and headers, and the operator who drove it is named as the actor of every row it writes, correctly, with their address. The prose claimed a cascade is "nobody" and that `system` is what a cascade looks like. `system` is what *no request* looks like: a script, a queue consumer, a migration. What holds everywhere is the narrower rule underneath it — the account's owner is never the actor merely for owning the row, and rides in `metadata.userId` instead. Both shapes are now driven, an operator's console endpoint and a server-to-server call, so the sentences cannot drift back.
  
  The acceptance is against a real instance over real D1 in the workers runtime, and every case asserts a table alongside the event — a trail that disagrees with the account table, the session table or the email queue is the defect, not a passing test. `/link-social` is driven over HTTP to prove the minted redirect writes no success row, the refusals are driven over HTTP to prove the endpoint's own error reaches the emitter, every send is checked against `pithy_email_jobs` rather than against the marker the emitter reads, the suppressed recipient is driven through the capability's own suppression table and the failed send through the jobs table genuinely not being there, and the no-token gate plants all five sensitive columns on the row — `accessToken`, `refreshToken`, `idToken`, `scope`, `password` — and asserts they are stored before asserting they are absent, because four of them had been null and passing for free.
  
  **One defect, two producers, and the second is why the fix moved down a level.** Better Auth's `deleteWithHooks` reads the row, runs `delete.before`, issues the delete, then runs `delete.after` gated on *the row it read* — never on the delete having removed anything. The unlink race above was the first thing that produced: two `/unlink-account` calls, one removal, two `auth/oauth_unlinked` rows. It was fixed where it was found, on the `account` hooks, and that was the wrong altitude. `/sign-out` reaches `internalAdapter.deleteSession(token)` and the same primitive, so concurrent sign-outs on one cookie all found the row, all issued a delete, exactly one removed anything, and all of them fired `session.delete.after` — `markSessionEnded` ran for each and `emitAfterRequest` wrote `auth/signout outcome=success` for callers that signed nobody out. Two hooks, one hole, and a third `delete.after` wired the obvious way would have been the third.
  
  So the guard is a primitive: `claimedDelete` builds the `delete` hook pair, issues the claim in `before`, and runs the supplied `after` only for the caller whose statement removed the row. The row's existence is the only single-winner fact available, so the claim *is* a delete — the same gate `consumeSession` already uses for concurrent token rotations. Better Auth's own delete then removes nothing, which it neither checks nor reports: `deleteAccount`, `deleteSession` and the user-deletion cascade all discard the count, so its control flow is untouched. Handing back a pair rather than two loose functions is the point — there is no `after` to register without a `before` beside it, and the `after` carries a private brand a survey can see.
  
  `onSessionRevoked` is inside that gate rather than beside it, because at-least-once still holds under it: the only way a claim loses is that another caller won it, and that caller runs the handler. What it buys is that tenancy hears about one removal once.
  
  **The gate is about the invariant, not about the two hooks that have one today.** `surveyDeleteHooks` walks whatever models a `databaseHooks` object holds and names every `delete.after` that did not come out of `claimedDelete`; it has no list of models of its own, so a third one added tomorrow is covered the day it lands. It reports what it *found* alongside what it faulted, and the gate asserts both — a check whose subject has gone missing would otherwise pass by finding nothing, which is the one failure a gate must not have. Its reach stops where `makeAuth`'s own hooks stop: an adopter's plugin registers database hooks separately, they never reach `options.databaseHooks`, and one wiring an unclaimed `delete.after` has the same defect with nothing here to say about it. That the survey can fail at all is established against hooks objects written in a test — a `before` that does something else, an `after` that borrowed a claimed `before`, an impostor declaring a flag — rather than from the instance it is pointed at.
  
  **What remains the dependency's, stated because it is not fixed and will not be from here.** The kit does not own `deleteWithHooks`; every `delete.after` Better Auth runs, including those of any plugin an adopter composes, still fires on a row that was read. Upstream already has the right shape in `consumeOneWithHooks`, which gates its after hooks on the consume — it has simply not been applied to `deleteWithHooks` or `deleteManyWithHooks`. And claiming by pre-empting the delete carries two preconditions that hold in this composition and are checked per model rather than assumed: no `delete.before` veto runs after the kit's own (plugin hooks are registered first, and `deleteManyWithHooks` running every row's `before` ahead of the delete is where that would show), and the delete being pre-empted is a real delete — Better Auth's `endPreservedSessions` passes a `customDeleteFn` that expires a row instead of removing it, and `consumeOneWithHooks` reads the row it is about to consume, so neither could take this claim. Neither is reachable here, with one adopter-reachable way to break the second that is worth naming rather than implying: a plugin's `init` may return options, `runPluginInit` merges them under the instance's own with `defu`, and the instance sets nothing for `preserveSessionInDatabase` — so a plugin turning it on would have session rows removed where Better Auth meant to expire them in place. `ClaimableTable` is the list of models for which that has been checked, and a model added to it is a decision rather than a spelling. The claim also costs one extra statement per removal, and a cascade over N sessions now issues N deletes where it issued one.

- [#629](https://github.com/pithy-sh/pithy/pull/629) [`0af7119`](https://github.com/pithy-sh/pithy/commit/0af7119842e77db3cf3b45bb982660e502b86313) Thanks [@kingmesal](https://github.com/kingmesal)! - Every capability reports the package that supplies it, beside the version it already reported. `GET /control-plane/manifest` carried a version per capability and no package name, and a version is only actionable joined against a release feed keyed by package — so a client had to derive one from the capability's name. `@pithy-sh/<name>` is right for most capabilities and wrong for the one that matters: the seam is named `controlplane` and ships inside `@pithy-sh/core`, so the guess asked about a package that has never been published, the join came back empty, and empty is indistinguishable from *up to date* for the most frequently released package in the feed. Each capability now sets `package` from its own generated `PACKAGE_NAME`, stamped from its own `package.json` — never derived from `name` by the framework, because a capability name and a package name are different kinds of thing and one package may ship more than one capability. `package` and `version` are null together, which is the adopter's own `app` capability: a name, no package, no version. The field is optional on the wire, so a manifest produced by a Worker deployed before this parses whole and reads as null, and a client falls back to whatever it guessed before rather than losing every pane over one key. A repo-wide gate enumerates the capability packages from the source tree and fails when one declares a package that is not its own `package.json` name, or reads the constant from a sibling. That second half asks where the import lands — it resolves the specifier against the capability's own directory and requires the result to be that package's `src/version.generated` — rather than matching the spellings a well-behaved import has. Matching shape cannot hold this claim: `.` is an ordinary character in a directory name, so a `..` segment is indistinguishable from a descent, and `../../core/src/version.generated` satisfies every pattern written to exclude exactly it.

- [#631](https://github.com/pithy-sh/pithy/pull/631) [`6a12e7b`](https://github.com/pithy-sh/pithy/commit/6a12e7b761f29f4a8113eebfdc062b1dbb8e8a6b) Thanks [@kingmesal](https://github.com/kingmesal)! - A refused social sign-in is now decided before Better Auth branches, so the two codes that told an attacker whether an account existed are never produced at all.
  
  Security: a refused social sign-in answered with a different code depending on whether an account existed at the address the provider asserted — `account_not_linked` only when a user row matched, `signup_disabled` only when none did — so pressing a provider button and reading the `Location` header enumerated accounts with no page load, needing one GitHub account and none on the target. It worked against `allowSignUp: false`, the configuration the kit's own guidance recommends, so the projects that followed the advice were the exposed ones.
  
  `account_not_linked` was returned only when a user row matched the provider-resolved address and `signup_disabled` only when none did. GitHub will assert any address its holder has typed in, verified or not, so the question could be asked about anybody. It worked against `allowSignUp: false`, the configuration the kit's own guidance recommends, so the projects that followed the advice were the exposed ones.
  
  **The refusal is now decided before Better Auth branches, so neither code is produced at all.** A kit plugin decorates `getUserInfo` on each provider object Better Auth has already built — wrapping it, never replacing it — and between that call and `handleOAuthUserInfo` there is nothing else. An identity already attached to an account signs in; an identity whose provider-**verified** address matches an account is linked and signed in; anything else is one refusal, the same one every time.
  
  Wrapping rather than replacing is what keeps it honest. Each provider's own resolver still runs, so no profile fetch is reimplemented — and `mapProfileToUser` is applied inside it, so the wrapper reads the effective verified flag by construction. Facebook, whose address is asserted verified for a documented reason and whose OAuth payload carries no `email_verified` claim at all, needs no special case.
  
  **Who gets in does not change.** Somebody who signed up with a magic link, presses Google — or GitHub, or Apple, or Facebook — and whose provider-verified address matches their account is linked and signed in on the first attempt, exactly as before. That is asserted per provider, driven end to end, with `allowSignUp` either way.
  
  The reason for a refusal survives server-side: it reaches `pithy_audit_events` as its own outcome with the true cause, which no 302 ever carried, because a 302 is also what a completed sign-in answers with.
  
  Also hardened on the way in: `errorCallbackURL` is normalized before Better Auth stores it — fragments, pre-existing `error` parameters and shapes that cannot be reasoned about are refused at the door — across both the body and the query, with one decoder mirroring `better-call`'s own and a gate that executes the real dependency rather than a model of it. A Better Auth plugin that surfaces callback refusals through a transport the capability cannot reach is refused at composition rather than silently uncovered.
- Updated dependencies [[`0af7119`](https://github.com/pithy-sh/pithy/commit/0af7119842e77db3cf3b45bb982660e502b86313)]:
  - @pithy-sh/core@0.7.3
  - @pithy-sh/email@0.3.7
  - @pithy-sh/secrets@0.2.6
  - @pithy-sh/turnstile@0.3.1

## 0.6.2

### Patch Changes

- Updated dependencies [[`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`ead1740`](https://github.com/pithy-sh/pithy/commit/ead17401ae8ad75366e86658604460d0aae14816), [`ead1740`](https://github.com/pithy-sh/pithy/commit/ead17401ae8ad75366e86658604460d0aae14816), [`32186ff`](https://github.com/pithy-sh/pithy/commit/32186ff9efe385665496f1ecafe315f4e248ae3a)]:
  - @pithy-sh/core@0.7.0
  - @pithy-sh/secrets@0.2.4
  - @pithy-sh/email@0.3.4
  - @pithy-sh/turnstile@0.3.0

## 0.6.1

### Patch Changes

- [#576](https://github.com/pithy-sh/pithy/pull/576) [`7d9a7c4`](https://github.com/pithy-sh/pithy/commit/7d9a7c48e26dffd9d1062af0b743049b967e78e1) Thanks [@kingmesal](https://github.com/kingmesal)! - A release now publishes what it built.
  
  `release:local` never ran a build. It versioned the packages and published whatever `dist/` was lying in the checkout, so the 2026-09-14 release put twenty-two packages of weeks-old compiled code on npm under fresh version numbers — and `@pithy-sh/organization`, never built in that checkout at all, with no `dist/` and every deep import resolving to nothing.
  
  This is those twenty-two, republished from a build. Nothing in the source changed; the artifact did.
  
  The release builds now, after the bump and before the publish, and packs every tarball through the gate CI already ran. `packFaults` gains the one question a tarball can answer about how old its build is: the version compiled into `dist/version.generated.js` must be the version being published.
- Updated dependencies [[`7d9a7c4`](https://github.com/pithy-sh/pithy/commit/7d9a7c48e26dffd9d1062af0b743049b967e78e1)]:
  - @pithy-sh/core@0.6.1
  - @pithy-sh/email@0.3.3
  - @pithy-sh/secrets@0.2.3
  - @pithy-sh/turnstile@0.2.3

## 0.6.0

### Minor Changes

- [#573](https://github.com/pithy-sh/pithy/pull/573) [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2) Thanks [@kingmesal](https://github.com/kingmesal)! - Your users get a name and a face they chose.
  
  `pithy_auth_users.image` held a link to whoever signed somebody in, written once and never again. So a page of twenty people was twenty requests to hosts the viewer did not choose, and somebody who signed in with GitHub was called whatever GitHub calls them, forever.
  
  The column now takes a second shape: bytes, stored in your own D1 as a bounded `data:` URL. The provider link it already holds still works and existing rows are untouched.
  
  The column was also unvalidated, and Better Auth's own `/update-user` passes `name` and `image` straight to the adapter — the `validator.input` mechanism reaches additional fields only, so a validator declared beside the column would have been a validator nothing ran. The rule now sits at the database hook, which every writer goes through: your route, Better Auth's, a social sign-in, an admin tool. `data:text/html` is a `data:` URL too, and that is the difference the allowlist exists to draw.
  
  A sign-in is treated differently from a person's own edit, and the asymmetry is deliberate: a provider's over-long name is truncated and an avatar the kit will not hold becomes initials, because nobody should fail to sign in over a display name Google gave them. A person setting their own gets a 400 telling them what to send.
  
  Rasters are served by URL from your own origin, versioned and `immutable`, so a roster costs one request per face once instead of its bytes on every read. **A vector never gets a URL and the route refuses to serve one** — an `<img src>` is inert by specification, but a URL is navigable and a navigated SVG runs script in the origin that served it. The attack is removed rather than managed with headers.
  
  The whole rule — allowlist, ceiling, the derived byte figure, and the serving split — is one module in `@pithy-sh/core`, because `@pithy-sh/organization` holds an account's mark under the identical one and two answers to *what may be stored as an image* is one of them being wrong.

- [#573](https://github.com/pithy-sh/pithy/pull/573) [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2) Thanks [@kingmesal](https://github.com/kingmesal)! - A session ending now takes the acting selection with it.
  
  `clearActing` existed, was exported, and **nothing called it** — so the acting selection outlived the credential that made it, one orphan row per sign-in, in a table with no TTL and no sweep. The capability's own schema says "signing out must take it with it"; there was no moment at which it could.
  
  Nothing in `@pithy-sh/organization` can see a sign-out, and the dependency runs the wrong way to fix that there. So `@pithy-sh/auth` grows an `onSessionRevoked` seam, and the project composing both joins them:
  
  ```ts
  auth({
    onSessionRevoked: async ({ id }, d1) => {
      await clearActing(organizationDatabase(d1), { sessionId: id });
    },
  }),
  ```
  
  **On the row, not on the sign-out route.** A sign-out, a revoke and an admin ending somebody's devices all delete the same row, so a listener hung off one endpoint would miss the others. It is handed this request's D1 binding because the auth instance is built per request, and it swallows what it throws — the session is already gone, and a listener's failure must not turn a completed sign-out into an error the caller retries.
  
  Composing `@pithy-sh/auth` without a listener is unchanged and requires nothing.
  
  The orphan row never conferred anything — every read re-joins memberships and matches the user id too — so this is growth rather than an access question.

- [#574](https://github.com/pithy-sh/pithy/pull/574) [`afc4235`](https://github.com/pithy-sh/pithy/commit/afc4235968d9d6b31470a356da1a95936a6fe98c) Thanks [@kingmesal](https://github.com/kingmesal)! - Signing out of your app no longer destroys the dev login.
  
  `pithy seed` used to mint a session row and the dev-login route handed that one row to a browser. A session is consumed by ordinary use, so the product's own sign-out revoked it — and from then on pressing `l` answered `404 No dev login has been seeded`, with a reseed in another terminal as the only way back in. Any sign-out did it, and testing sign-out is a normal thing to do while building a product that has one.
  
  The seed now mints a signed **claim** naming the user, and the route exchanges it for a fresh session each time the link is opened. Sign-out revokes the session it should and leaves the way back in alone.
  
  Three things follow from it. `pithy_auth_sessions` holds no row until somebody actually signs in, so a seeded session no longer appears in admin panes as a device nobody used. The fingerprint that made a stored token stale after a secret rotation is gone, because nothing is stored to go stale. And a rotation now invalidates the claim instead — reseed after one, which was already the expected move.
  
  **Breaking: `logs/dev-login.json` changes shape.** `cookieName` and `cookieValue` are replaced by `claim`. Anything reading that file for a cookie must instead open `DEV_LOGIN_ROUTE` with the claim in the `t` parameter; `pithy dev` already does. Reseed once after upgrading — an artifact from an older release has no claim in it and is refused as unreadable rather than half-honored.
  
  The claim is a credential, and `pithy dev` keeps it out of the terminal on every run that can open a browser itself. A non-interactive run, or one with two workers composing auth, must print a link somebody clicks, so it prints one — `claimIsPrinted` in `dev/devLogin.ts` is where that boundary is stated and asserted.

### Patch Changes

- [#573](https://github.com/pithy-sh/pithy/pull/573) [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2) Thanks [@kingmesal](https://github.com/kingmesal)! - Three migrations said D1 does not enforce foreign keys. It does.
  
  `PRAGMA foreign_keys` is on, a cascade fires, and an orphan insert is refused with `FOREIGN KEY constraint failed` — measured against a real binding in two separately configured pools, and now pinned by a test in `@pithy-sh/core` that checks both directions.
  
  The convention those docblocks describe is unchanged and still right: no foreign key crosses a capability boundary, because a constraint from one capability's table to another's binds two release cadences together and breaks the day either moves to its own database. What changes is the reason given for it. A false reason is worse than none, because it ends the conversation — and it was ending it on the platform rather than on the boundary, which is where the real trade is.
  
  Nothing about any schema moves. Within a single capability's own tables a foreign key is available and is still not used; that is worth revisiting per table rather than as a rule.

- [#573](https://github.com/pithy-sh/pithy/pull/573) [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2) Thanks [@kingmesal](https://github.com/kingmesal)! - Volunteering for an ownerless account now takes standing over it.
  
  **Security: a member of any account that had never transferred ownership could make themselves its owner, in two requests, irreversibly.** `nominate()` allowed a self-nomination whenever nobody held the account and checked nothing else, and the route that reaches it carries membership and no power — deliberately, because the obvious `billing:manage` gate demands the owner the account does not yet have.
  
  The reachability is the part worth stating: `founderRole` gives a founder the first *assignable* administering role and the conferred role is unassignable by definition, so **every account is ownerless from the moment it is founded** and stays so until somebody completes a transfer. So "anybody in it may volunteer" meant any member of almost every account — and since a transferable role must administer, that self-transfer took a reader holding `organization:read` to `members:manage`, `billing:manage` and `organization:delete`. Nothing undid it: the conferred role is unassignable, so demote, remove and leave all refuse it.
  
  A volunteer must now already administer the account. That closes it without closing the account, because `founderRole` is defined as an administering role — a fresh account always has somebody who can take it on. The rule lives in `nominate()` rather than as route middleware, so an adopter calling the store directly gets it too.
  
  Three other defects found in the same pass:
  
  - `acceptNomination` dereferenced `withD1Retry`'s result without checking it. That wrapper returns `undefined` when a unique-constraint failure lands on a retry, so a transient fault could surface as a `TypeError` and a 500 rather than the refusal the code intends.
  - `acceptInvitation` reported an invitation as accepted while its row was still `pending`. `d1.batch` is a transaction, so the membership collision that reaches the fallback rolls the status update back with it — leaving a live redeemable token, an offer still listed as outstanding, and an audit row saying otherwise. The offer is now consumed on that path, which is what the module already documented.
  - `catalog.powersOf`, `roleAllows` and `administers` threw a `TypeError` for a role named `toString`, `constructor` or `valueOf` — the lookup reached `Object.prototype`, so `?? []` never fired. They deny now, which is what their own comment claimed. Unreachable from inside this package, which decodes every role through `Role` first, and reachable from an adopter's own handler, which is the advertised use.
  
  And in `@pithy-sh/auth`, `sanitizeProfile` let a `name` that was not a string through untouched, so a provider sending a number or an object at sign-up reached the column. It is replaced now, as an over-long one already was.
- Updated dependencies [[`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2), [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2), [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2), [`afc4235`](https://github.com/pithy-sh/pithy/commit/afc4235968d9d6b31470a356da1a95936a6fe98c), [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2)]:
  - @pithy-sh/core@0.6.0
  - @pithy-sh/secrets@0.2.2
  - @pithy-sh/email@0.3.2
  - @pithy-sh/turnstile@0.2.2

## 0.5.0

### Minor Changes

- [#567](https://github.com/pithy-sh/pithy/pull/567) [`e10c22b`](https://github.com/pithy-sh/pithy/commit/e10c22b9b22fe6307376bdaf95f98f268824a477) Thanks [@kingmesal](https://github.com/kingmesal)! - Disconnecting a provider now requires a recent sign-in too.
  
  Connecting one has since the last release. Disconnecting was left on Better Auth's own guard, which reads the age of your session row against a 24-hour default — a window nobody chose, and one that `/token/rotate` resets, so ordinary refreshing kept it open and anyone holding a stolen refresh token could reopen it at will.
  
  Both directions now read the authentication instant a rotation carries forward, in one fifteen-minute window, and a refusal is recorded either way. A provider is never the last way in here, so detaching them all was the thing worth gating.
  
  Security: stripping a connected provider now requires an authentication from the last fifteen minutes, measured so that a token rotation cannot reset it.

## 0.4.0

### Minor Changes

- [#565](https://github.com/pithy-sh/pithy/pull/565) [`0657549`](https://github.com/pithy-sh/pithy/commit/0657549d250a2f97c591d7ab1336f0e019d72831) Thanks [@kingmesal](https://github.com/kingmesal)! - Connect a provider whose email differs from your account's.
  
  A GitHub account whose primary address is not the one you signed up with could be signed in with but never attached. Signed in, you can now connect it: both sides are proven at that moment, and the address still has to be one the provider has verified.
  
  Connecting requires a recent sign-in rather than merely a valid session. Attaching a provider grants permanent access — afterwards sign-in resolves by account id and the email stops mattering — so it is gated the way disconnecting one already is, and the refusal is recorded.
  
  The window measures time since you authenticated, which is not the age of your session. Sessions carry a new `authenticated_at`, stamped at sign-in and carried forward verbatim by `/token/rotate`; a migration adds the column, and a session that predates it stays undated through every rotation, so it re-authenticates once and never fakes freshness. Gating on session age instead would have been reset by every ordinary refresh, and on demand by anyone holding a stolen refresh token.
  
  Security: attaching a social provider now requires an authentication from the last fifteen minutes, measured so that a token rotation cannot reset it.

- [#562](https://github.com/pithy-sh/pithy/pull/562) [`f254c69`](https://github.com/pithy-sh/pithy/commit/f254c6920976cd0b01a4d97e78291f6ee2344469) Thanks [@kingmesal](https://github.com/kingmesal)! - The sign-in screen stops promising an account a provider will refuse.
  
  With email sign-up on and `github: { allowSignUp: false }` — the configuration per-provider sign-up exists for — the screen said "Signing in creates one." directly beneath a GitHub button that would refuse. True of the link, false of the button, and the reader found out after a full round trip to GitHub.
  
  Each provider's sign-up policy now reaches the browser, so the sentence can say which half it means. Nothing changes for a project where everything may sign up.
  
  A copied screen predating the field reads it as absent, which means "no provider refuses" — what every project's behavior was until now.

### Patch Changes

- Updated dependencies [[`0657549`](https://github.com/pithy-sh/pithy/commit/0657549d250a2f97c591d7ab1336f0e019d72831)]:
  - @pithy-sh/core@0.5.0
  - @pithy-sh/email@0.3.1
  - @pithy-sh/secrets@0.2.1
  - @pithy-sh/turnstile@0.2.1

## 0.3.0

### Minor Changes

- [#557](https://github.com/pithy-sh/pithy/pull/557) [`a65cc8f`](https://github.com/pithy-sh/pithy/commit/a65cc8f4b55d6ee584e87b2a743b34bc9d4e4465) Thanks [@kingmesal](https://github.com/kingmesal)! - GitHub sign-in no longer mints a second, empty account.
  
  A GitHub account whose primary address is not the one you signed up with matched nothing here, and signing in created a fresh user beside your real one. That is most people's GitHub — a personal primary with the work address secondary — and there was no way to say "GitHub may sign people in, but not create accounts."
  
  `allowSignUp` is now per provider, so a project can let email create accounts while GitHub only signs existing ones in. A GitHub sign-in matching no account refuses and mints nothing, and the sign-in screen explains why in three sentences: what GitHub told us, that a secondary address will not do it, and the remedy. A bare refusal would send somebody to verify an address that is already correct.
  
  The resolution rule is the kit's now, and yours to replace with `auth({ resolveGithubUserInfo })`. It reads the primary and only the primary, reports GitHub's own per-address verified flag rather than asserting one, and fails closed when GitHub does not answer — so an outage reads as an outage instead of "your account does not exist."
  
  A provider is also no longer the last way in. Magic link is unconditional here, so unlinking the only connected provider is allowed — which is what makes an account stranded by the old behavior recoverable without a merge rule: sign in to it by email, disconnect GitHub, then connect it where it belongs.
  
  Connecting a GitHub whose primary differs from your account's address is still refused, deliberately, and `docs/github-oauth.md` says what that is waiting on.

### Patch Changes

- Updated dependencies []:
  - @pithy-sh/core@0.4.1
  - @pithy-sh/email@0.3.0
  - @pithy-sh/secrets@0.2.0
  - @pithy-sh/turnstile@0.2.0

## 0.2.1

### Patch Changes

- Updated dependencies [[`65d9ba0`](https://github.com/pithy-sh/pithy/commit/65d9ba01ebb3790f744306b3a7e6042212d6c369)]:
  - @pithy-sh/email@0.3.0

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

- [#546](https://github.com/pithy-sh/pithy/pull/546) [`caab3fa`](https://github.com/pithy-sh/pithy/commit/caab3fab1c08b7f4b8f515c03d7d58e08e4f7bae) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy secrets ls` and `pithy doctor` stop asking for credentials the configuration has turned off.
  
  One `doctor` run contradicted itself: it reported `SUPPORT_BUCKET (r2) declined in pithy.config.ts — Attachments are off, so nothing would ever be written to it`, and then asked for the R2 credential whose only purpose is reaching that bucket. Elsewhere it listed Apple and Facebook credentials for a project whose auth composes Google and GitHub and nothing else.
  
  The list reads as a checklist, so an operator could not tell *not yet done* from *will never apply*, and every run re-raised the same settled questions. The prose softened it — *"fine to leave until you need it"* — but softening a line is not the same as not printing it, and *until you need it* is wrong for a credential the configuration has already refused. A report that lists things which cannot matter trains the reader to skim, which is what a bring-up checklist must not do.
  
  A capability now declares which of its secrets its own configuration has put out of reach, and both surfaces read it. `auth` names a provider that is not enabled; `support` reuses the predicate that already suppresses the bucket binding, so the three settings behind it cannot drift from the credential; `payments` names the case where every rail is off.
  
  **A credential is only hidden when nothing can reach it, and that question is asked per environment.** A provider gated on `compositionEnvironment() === "prod"` reads as disabled to a CLI that composes once with no environment stamped — so the fix, written naively, hides the credential production needs and drops it from the outstanding work. Applicability is therefore resolved once per declared environment and unioned: in reach anywhere is in reach. A configuration that will not load contributes a permissive answer rather than being skipped, because skipping narrows toward hiding.
  
  The per-stanza check keeps its own answer. Where one Worker declines a binding and another does not, the credential is still outstanding for the second and silent for the first — a project-wide union alone would have printed, under the first Worker's own decline, a finding it could never close.
- Updated dependencies [[`caab3fa`](https://github.com/pithy-sh/pithy/commit/caab3fab1c08b7f4b8f515c03d7d58e08e4f7bae), [`3e55d2f`](https://github.com/pithy-sh/pithy/commit/3e55d2f467527c5f329b47e81c3d150c701feef9), [`3e55d2f`](https://github.com/pithy-sh/pithy/commit/3e55d2f467527c5f329b47e81c3d150c701feef9)]:
  - @pithy-sh/core@0.4.0
  - @pithy-sh/email@0.2.0
  - @pithy-sh/secrets@0.2.0
  - @pithy-sh/turnstile@0.2.0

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
- Updated dependencies [[`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5), [`a24ebff`](https://github.com/pithy-sh/pithy/commit/a24ebff4bbe18f5571344dd3f79113a809494fc5)]:
  - @pithy-sh/email@0.1.7
  - @pithy-sh/core@0.3.0
  - @pithy-sh/secrets@0.1.6
  - @pithy-sh/turnstile@0.1.6

## 0.1.5

### Patch Changes

- Updated dependencies [[`ac4db92`](https://github.com/pithy-sh/pithy/commit/ac4db92f6549c57c88b68d68eccaa552480ec437)]:
  - @pithy-sh/core@0.2.0
  - @pithy-sh/email@0.1.5
  - @pithy-sh/secrets@0.1.5
  - @pithy-sh/turnstile@0.1.5

## 0.1.4

### Patch Changes

- [`1b3a116`](https://github.com/pithy-sh/pithy/commit/1b3a116e2f21d9c80fa1e494270205f7f8224c2c) Thanks [@kingmesal](https://github.com/kingmesal)! - Every distributed file carries its SPDX notice.
  
  The source stamper has always run on `src`. Nothing stamped what is built from it — tsdown drops a file's leading comment on emit, and `tsc --emitDeclarationOnly` drops one that is not attached to a declaration — so the `.js` and `.d.ts` an adopter actually opens carried no notice while every source file did. The tarballs have always shipped `LICENSE` and declared a license, so nothing was ever unlicensed; what was missing is the notice on the artifact.
  
  Both halves are stamped now, from **the package's own declared license**, through the same `buildHeader` that writes source. `@pithy-sh/audit` is `FSL-1.1-MIT`, so this is not a formality: a notice fixed at MIT would have put the wrong terms on its compiled output while its source read correctly.
  
  `bun run verify-published` refuses a tarball shipping a `dist` file without one.
  
  No code changed in this release for most of these packages — the bytes differ only by the two comment lines at the top of each built file.
- Updated dependencies [[`82bb9a0`](https://github.com/pithy-sh/pithy/commit/82bb9a0ce3a70ac0f66cc86d8b7bae64f9a3109e), [`509d921`](https://github.com/pithy-sh/pithy/commit/509d921580b6630d27a7534f29206e8e8a4d3678), [`1b3a116`](https://github.com/pithy-sh/pithy/commit/1b3a116e2f21d9c80fa1e494270205f7f8224c2c)]:
  - @pithy-sh/core@0.1.5
  - @pithy-sh/email@0.1.4
  - @pithy-sh/secrets@0.1.4
  - @pithy-sh/turnstile@0.1.4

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
  - @pithy-sh/email@0.1.3
  - @pithy-sh/secrets@0.1.3
  - @pithy-sh/turnstile@0.1.3

## 0.1.2

### Patch Changes

- [`b8673f3`](https://github.com/pithy-sh/pithy/commit/b8673f3a08377ecaff9f43aad600d6aae0660ef4) Thanks [@kingmesal](https://github.com/kingmesal)! - Every package installs from npm. Twenty of them did not.
  
  `0.1.0` and `0.1.1` published their dependencies on sibling packages as `workspace:*`. That is a Bun, pnpm and yarn convention, and **npm does not implement it** — measured both ways, `npm pack` leaves it verbatim from the package directory and from the repository root with `-w`. Changesets publishes through `npm publish`, so the range reached the registry unrewritten and no resolver could do anything with it. `bun add @pithy-sh/cli` failed before installing anything. Only `core` and `ui-react` worked, because they depend on no sibling.
  
  Internal dependencies now carry a concrete range, which Changesets already maintains across releases, and which still resolves to the workspace locally — a package's siblings link exactly as before.
  
  **Nothing in this repository could have caught it.** Every test here runs inside the workspace, where `workspace:*` resolves perfectly; the range is only wrong once it leaves. So the check moved to where the evidence is: `verify-published` now extracts the manifest from a real tarball rather than reading the one on disk, and fails on a workspace range in anything a consumer installs. A devDependency keeps it, because a consumer never installs one.
- Updated dependencies [[`b8673f3`](https://github.com/pithy-sh/pithy/commit/b8673f3a08377ecaff9f43aad600d6aae0660ef4)]:
  - @pithy-sh/core@0.1.2
  - @pithy-sh/email@0.1.2
  - @pithy-sh/secrets@0.1.2
  - @pithy-sh/turnstile@0.1.2

## 0.1.1

### Patch Changes

- [`dfda7b2`](https://github.com/pithy-sh/pithy/commit/dfda7b25c897f3fe30ad7d498dde1216a25edc09) Thanks [@kingmesal](https://github.com/kingmesal)! - Released from CI, with provenance.
  
  Every package's first release was cut from a laptop, and a laptop has no OIDC identity to attest with — so `0.1.0` carries no provenance. This one is built and published by the release workflow over npm trusted publishing, so `npm audit signatures` can verify each tarball came from this repository, from `main`, from the workflow that claims it.
  
  No code changed. The difference is what an adopter can prove about what they installed.
- Updated dependencies [[`dfda7b2`](https://github.com/pithy-sh/pithy/commit/dfda7b25c897f3fe30ad7d498dde1216a25edc09)]:
  - @pithy-sh/core@0.1.1
  - @pithy-sh/email@0.1.1
  - @pithy-sh/secrets@0.1.1
  - @pithy-sh/turnstile@0.1.1

## 0.1.0

### Minor Changes

- [#268](https://github.com/pithy-sh/pithy/pull/268) [`5e8ba23`](https://github.com/pithy-sh/pithy/commit/5e8ba23505c26e8e64f49e6052d6727f5c920373) Thanks [@kingmesal](https://github.com/kingmesal)! - A list of user ids resolves in one query.
  
  `admin/users.ts` could answer "this user" and "a page of users", and nothing in between. So every app composing auth that keeps its own membership or team table did one `getUser` per person to render a roster — and the alternatives were worse: reading `pithy_auth_users` directly is a second definition of somebody else's schema, and paging `listUsers` to find twelve people scans a table that grows without bound.
  
  `getUsers(db, ids)` returns a `Map<string, User>`. A map because the caller already has the order — it is holding the id list — and what it lacks is the lookup; an array in input order would also quietly imply that a missing user leaves a hole in it.
  
  A missing id is an absence, not an error: a membership can outlive the user row it names, and the pane has to render that gap rather than fail the screen. Duplicate ids collapse to one entry and one bound parameter. An empty list issues no query at all.
  
  The list is bounded at `MAX_USER_LOOKUP`, and past it the call is refused with the cap named rather than truncated — answering for 100 of somebody's 140 members would be a wrong roster presented as a right one. The cap is 100 because two numbers meet there: it is D1's bound-parameter budget for a statement that binds nothing else, and it is `MAX_PAGE_SIZE`, so the largest page the kit hands out always resolves in one call.
  
  Found while building the dashboard on the kit: its Team pane lists organization members, and every one of them needed a name.

- [#272](https://github.com/pithy-sh/pithy/pull/272) [`5e93279`](https://github.com/pithy-sh/pithy/commit/5e9327927c0f59e1d94387f2880ddba0043ec600) Thanks [@kingmesal](https://github.com/kingmesal)! - An adopter can compose their own Better Auth plugins, and `pithy migrate` creates the tables those plugins need.
  
  `packages/auth/src/instance/auth.ts` hardcoded four plugins and nothing in the capability's config reached them, so an adopter who needed `organization`, `passkey`, `twoFactor`, `apiKey`, `admin` or a generic OAuth provider had two options: fork the capability, or stop using it. That is a large part of what Better Auth is, closed off by a list. `auth({ plugins: [organization()] })` is now the whole of it.
  
  **The four the kit composes are fixed, and additive is the rule.** `bearer`, `jwt`, `magic-link` and `emailOTP` are always present and are composed **first**; the adopter's list is appended. `magic-link` and `emailOTP` are the sign-in this product promises and there is no password to fall back to; `jwt` mints the JWKS the control-plane seam verifies against, and `bearer` is how a mobile client presents its credential. Better Auth merges plugin endpoints by id with the later registration winning, so "adding" one of the four would silently redefine it — a config that names one is refused at `auth()`, by name, and so is a list that repeats an id.
  
  **A plugin's tables are created, not deferred.** The kit's migration model had no path for tables an adopter introduced through a capability's plugin, and an app whose plugin queries a table nobody created fails at runtime on the first call. It needed no new path: the plugin list is in `pithy.config.ts`, which is the file `pithy migrate` already imports to collect capabilities. The auth capability asks Better Auth what schema the composed list implies, subtracts the schema its own four already imply, and contributes **one ordinary Kysely migration per plugin** — `0300_auth_0002_plugin_<id>` — beside `0001_init`, each with a tested `down`. Both halves of a plugin's schema are derived: `organization` creates `organization`, `member` and `invitation` **and** adds `active_organization_id` to `pithy_auth_sessions`, and a create-table-only reading would have shipped a schema where `setActive` fails on the first call.
  
  Three consequences worth stating. A column added to a table that already exists is **nullable** whatever the plugin declares, because SQLite will not add a `NOT NULL` column to a table with rows — Better Auth writes the value on every insert it makes, so the constraint holds where the plugin enforces it. A plugin's tables carry the plugin's own names, not `pithy_auth_*`; a collision with a table this capability owns, or between two plugins, is refused at `auth()` naming both, and a collision with a table another composed capability declares in the same D1 is refused at boot, which is the first moment anything can see both. And **removing** a plugin needs the same care as removing a capability — roll its migration back while it is still composed, then take it out of the config.
  
  **The client's surface is the adopter's to compose, and it needs no cast.** Better Auth builds a client from its own plugin list and the server's type never crosses into a browser bundle, so `organizationClient()` beside `organization()` is the answer, and `AuthInstance` is now parameterized in the plugin tuple for the one thing that genuinely needs the server's type — `inferAdditionalFields`. A typecheck-enforced test in the auth package compiles `authClient.organization.create(…)` with no cast anywhere in it.
  
  **Nothing an adopter plugs into a capability is invisible any more.** `Capability.extensions` is a new, additive, descriptive field on the composition contract — `{ kind, id, tables }` — and `pithy doctor` prints a `Capability extensions:` block from it. A composed plugin has no `package.json` for `Project capabilities:` to name it from, and it still adds routes to the Worker and tables to the database. The block is the only one in that report that is not a finding: an extension is a deliberate act, so it never fails the exit and `--terse` omits it. A capability declares its own, so the next extension point anywhere is a line in the report rather than a new check in the CLI.
  
  A project that composes no plugins is unchanged: one migration, no extensions, the same four plugins in the same order.

- [`efd2e0e`](https://github.com/pithy-sh/pithy/commit/efd2e0ee8b4c9ec6c4c323a325d45ea487970e6c) Thanks [@kingmesal](https://github.com/kingmesal)! - One sub-list that will not read costs its own pane, not the whole user page.
  
  `GET {base}/admin/users/:userId` fanned three independent D1 reads out through `Promise.all` — sessions, devices, linked providers. One of them failing threw out of the handler and 500'd the request, so a support agent looking at an account that is already in trouble saw nothing at all: not the user, not the lists that did read.
  
  Each read is guarded on its own now, and still concurrent — the guard is inside each arm. `AdminUserResponse`'s three lists are two-state values: `read` carries the rows and, where there is a bound, whether it cut them short; `unavailable` carries nothing. **An empty array means this user has none, and that is the distinction the flat shape could not make** — a pane rendering "no active sessions" over a list nobody read is telling a support agent something that was never established. The rows sit behind the state, so a client cannot reach them without narrowing.
  
  The audit event records `null` rather than `0` for a list that did not read, for the same reason: the trail answers *how much did this caller see*, and a zero there is a claim about the user.
  
  `getUser` stays unguarded. It is the subject of the pane, not a contributor to it, and its absence is still a 404.
  
  **Nothing from the throw travels.** `unavailable` carries no reason — what a D1 read throws names a query and a table, and this response crosses a trust boundary to a management client.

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

- [`550ec2e`](https://github.com/pithy-sh/pithy/commit/550ec2ea903460056f81e4de49e472d64d0569a6) Thanks [@kingmesal](https://github.com/kingmesal)! - `updateUser` ships from the browser client.
  
  `docs/I18N.md` states the rule — `pithy_auth_users.locale` is the one home for a person's language, so do not put language in your own preferences table — and `packages/i18n/README.md` documented the write-through as `persist: (next) => updateUser({ locale: next })`. There was no `updateUser`. An adopter following the guidance either stood up a second Better Auth client with `inferAdditionalFields`, duplicating configuration `@pithy-sh/auth` already owns, or spelled out `/update-user`, the content type and the guard one deep import below the surface every other auth call goes through.
  
  It is built the way every call in that module is: through `callAuth`, same-origin checked, cookie mode, never throwing, no schema library in a browser bundle.
  
  `locale` is the only kit user field declared `input: true`, because a reader's own preference is the opposite of a device id — and `null` is accepted, because taking a language choice back is an ordinary thing a reader does.

- [`e17e651`](https://github.com/pithy-sh/pithy/commit/e17e651a02b25df41a127117d07046683c3f2499) Thanks [@kingmesal](https://github.com/kingmesal)! - A refused sign-in is recorded, and a refusal a screen can read.
  
  **No Better Auth denial had ever reached the audit trail.** `onAPIError: { throw: true }` reads as though an endpoint's `APIError` reaches the Hono boundary, and none of them do: better-auth re-raises it straight into better-call's own catch, which renders it as a Response and returns it. The throw is swallowed one frame later by the library that asked for it. So the `emitDenied` call gated on catching one had never run — not for a failed one-time code, not for a bad magic link, not for a refused OAuth callback, which between them are the largest class of security event this capability has. It reads the refusal off the Response now.
  
  **And it is recorded only where a denial is a sign-in attempt.** `emitDenied` writes `auth/signin outcome=denied actorType=anonymous`, which is the row a brute-force alert counts, and the catch-all carries far more than sign-in. A logged-out tab polling `/update-user` with a stale cookie is not a failed sign-in, and recording it as one would let an unauthenticated loop bury real credential-stuffing under noise wearing the same shape.
  
  **Every Better-Auth-owned route was unreadable to the browser client.** `readFailure` read `body.error` and nothing else, so a refusal in Better Auth's own flat `{ message, code }` — the one-time code, the magic link, sign-out, `get-session`, the social handoff — became `client/unreadable`, and a person who mistyped their code was told the app was broken rather than that the code was wrong. In a screen `pithy ui add` copies into a repository Pithy cannot reach. It reads both shapes now, and `code` arrives in whichever vocabulary produced it: `auth/invalid_token` is ours, `INVALID_OTP` is Better Auth's.
  
  **The wire is unchanged, deliberately.** Re-homing Better Auth's body into the kit envelope was tried and taken back out. `packages/auth/README.md` documents `createAuthClient` from `better-auth/client` as a first-class client surface, and its fetch layer builds an error as `{ ...parsedBody, status }` — so rewriting the body would make `error.code` `undefined` for every adopter on the documented path. The flat shape is a contract we do not own. This side learns to read it.

- [`d580257`](https://github.com/pithy-sh/pithy/commit/d580257127bf94b3ed9dfcb8988d345df9f9b11b) Thanks [@kingmesal](https://github.com/kingmesal)! - better-auth moves to 1.7, and a gate now watches its schema.
  
  **Adopters were already on it.** `@pithy-sh/auth` declared `^1.6.29` while `1.7.1` was published, and the repository's `bun.lock` — a dev artifact that ships with nothing — pinned `1.6.29`. So every test this package has ever run went against a version no adopter installs. A range that resolves to something new is silent by construction, which is the whole reason this went unnoticed.
  
  Two schema changes came with it, and both are amendments to `auth_0001_init` rather than a `0002`, because nothing is published and no database holds a row to carry across.
  
  **`pithy_auth_jwks` gains `alg` and `crv`**, both nullable, as 1.7's `jwt` plugin declares them. Without them every sign-in that minted a signing key died on `table pithy_auth_jwks has no column named alg`.
  
  **`pithy_auth_accounts` gains `issuer`, and the pair `(issuer, accountId)` is now the account's identity**, with a unique index on it. A provider id is a name this project chooses; an issuer is what the identity provider calls itself — so two providers configured against one directory could assert the same `accountId` and land on two rows. Better Auth's own upgrade guide has existing deployments take a maintenance window, audit for collisions and backfill the column. Nothing here has been released, so it is simply declared.
  
  **And the gate that would have caught both.** `betterAuthSchemaDrift.workers.test.ts` runs the migration and compares every column Better Auth declares for the kit's own plugin set against what the tables actually have. `pluginSchemaDelta` already asks `getSchema` this question for an *adopter's* plugin, subtracting the kit baseline — so the baseline was the one schema in this package nothing checked. It found `issuer` on its own, after the suite was already green: 419 tests passing and a column missing.

- [`a3530e8`](https://github.com/pithy-sh/pithy/commit/a3530e84e77f5f52da7601154b74de44aaeb6765) Thanks [@kingmesal](https://github.com/kingmesal)! - Better Auth's refusals speak the reader's language.
  
  Every sentence a Pithy screen renders went through the translator seam except the ones Better Auth raised. Those arrived in English, from its own vocabulary, on a screen that was otherwise entirely in Spanish — and they are met by the most ordinary mistake there is. A reader who mistyped their one-time code was reading `Invalid OTP`.
  
  **Translated at the server, which is the one place these can be translated at all.** `docs/I18N.md` holds that a `PithyError`'s `message` stays English permanently, because it is at once the operator's diagnostic and the fallback for a client that cannot translate. These are not `PithyError`s: Better Auth owns those routes and answers them in its own flat `{ message, code }` before anything of ours sees the failure, so there is no payload for a client to key on. `@better-auth/i18n` (MIT) substitutes the message and keeps the English on `originalMessage`, so nothing is taken from whoever reads a log. It also reaches a caller the client seam cannot — a mobile app holding a bearer token gets the reader's language without shipping `@pithy-sh/i18n`.
  
  **One negotiation, not two.** The locale is `c.var.locale`, resolved by the project's own configured chain before the instance was built. The plugin's `header`, `cookie` and `session` strategies are deliberately unused: two chains over one page is the bug where a reader who chose Spanish with `?lang=es` gets Spanish screens and English errors. A project that never composes `i18n` negotiates nothing and reads byte for byte what it read before.
  
  **The words are layered, never copied.** The plugin ships 22 languages, maintained upstream; this kit writes only what they are missing. That turned out to matter: of the 52 codes the composed plugin set can raise, their `es` covered 34 — and the 18 it missed included every one of `emailOTP`'s. `INVALID_OTP`, `OTP_EXPIRED` and `TOO_MANY_ATTEMPTS` are the whole vocabulary of a passwordless sign-in going wrong, which is to say the only ones most readers will ever see.
  
  **And a gate, because the property is only true as a set.** Every code the composition can raise must be translated or named in `ENGLISH_ON_PURPOSE` with the reason it stays English — those are adopter misconfigurations, where an English sentence is easier to search for and no harder to fix. A code Better Auth adds in a later release fails the build instead of quietly reaching somebody in English.

- [#103](https://github.com/pithy-sh/pithy/pull/103) [`c58405e`](https://github.com/pithy-sh/pithy/commit/c58405ef35bf57cbd0ddf70c5f8651bba90d6b4f) Thanks [@kingmesal](https://github.com/kingmesal)! - Everything between the control-plane seam and a management client that can actually address a project and read something from it.
  
  **A Worker's address is declared once.** `domains: { prod: { pattern, zone } }` in a Worker's own `pithy.config.ts`, per environment, and the `routes` entry with `custom_domain` and `vars.BASE_URL` are generated from it. Three commands used to reconstruct that address three different ways — `pithy env` scraped the first route, `email provision` and `turnstile` read a hand-set `BASE_URL`, and `deploy` scraped whatever URL wrangler last printed — and nothing noticed when they disagreed. One resolver replaces all three, preferring the declaration, falling back to a route and then to the var, so a project that predates this keeps working and is never told to migrate. `pithy init` and `pithy worker add` ask for it against the account's **real Cloudflare zones**, so a typo fails at `init` with a list of what exists rather than at `deploy` with a Cloudflare error to decode; the prompt is skippable, and it degrades to free text when the account is unreachable.
  
  **`pithy deploy` proves the Worker it shipped is the one answering.** `GET /health` now reports the running build, and deploy probes the *declared* domain and asserts the version matches what it just shipped. A liveness check would not catch the failure worth catching — the old version answering happily at the declared domain while the deploy landed somewhere else. It retries through propagation, and reports a gradual rollout as inconclusive rather than failed.
  
  **`CF_VERSION_METADATA` is finally bound.** The logger has always read it and `docs/LOGGING.md` has always documented it, but no template declared the binding, so the `version` field was absent in every scaffolded project and nobody could correlate a log line to the deploy that produced it. Both scaffolds now emit it, `pithy upgrade` adds it to an existing project, and a parity test holds the two generators together — two unsynchronised producers is *how* it went missing. The id reaches five consumers: every log record, every audit event, the control-plane manifest, a `pithy-worker-version` header on every control-plane response, and the deploy check.
  
  **The manifest reports both version axes.** The Cloudflare build id says *which build* — the answer for forensics. The composed `@pithy-sh/*` versions, per capability and never aggregated, say *which features* — the answer for "should this customer upgrade" and "who is exposed to what we just fixed". A Worker cannot read its own `package.json`, so each package's version is stamped into a committed constant with a CI check against drift.
  
  **Registration is self-sufficient.** `pithy dashboard connect` resolves the Worker URL itself instead of demanding `--worker-url`, names its Worker and refuses ambiguity in a multi-Worker project, and sends the seam's `basePath` — the one address a client cannot discover, because it *is* the manifest's address. Without it an adopter who mounted the seam at `/admin` registered cleanly, passed the ping at the assumed path, and then 404'd on every call.
  
  **Admin routes on the capabilities that shipped before the seam.** `@pithy-sh/auth` (find and read users with sessions and devices; revoke a session, sign a user out everywhere, revoke a device — no impersonation), `@pithy-sh/audit` (page the trail, read one event in full), `@pithy-sh/email` (jobs by status and in detail, retry, the suppression list), `@pithy-sh/ledger` (balances and history, read-only). Least-privilege scope per operation, audited including reads, keyset pagination on every list through one shared core helper, and each declaration drift-tested against the router that actually mounted.
  
  **The replay guard holds.** A control-plane token is now spendable exactly once, claimed with `INSERT … ON CONFLICT DO NOTHING` on the `jti` primary key — strongly consistent, wherever the requests land. The KV guard it replaces had no compare-and-set and was eventually consistent across colocations, so a replay arriving at a different colo inside the propagation window passed. Narrow is not harmless: a nudge sends real people a second email. KV stays selectable behind the same interface with the race stated; the D1 default needs no KV namespace at all.

- [#60](https://github.com/pithy-sh/pithy/pull/60) [`3133990`](https://github.com/pithy-sh/pithy/commit/3133990da6dda8af5f2d0dffc34fa919ff3564c5) Thanks [@kingmesal](https://github.com/kingmesal)! - New package: `@pithy-sh/auth` — passwordless sign-in (magic link, email OTP, Google, Apple) for mobile and web. Short-lived JWT access tokens verified locally against published JWKS, rotated refresh sessions, CSRF-protected web cookie sessions, and a per-device session registry. Fills core's `bearer`/`session` strategies, auto-gates its send routes with turnstile when composed, runs two-tier rate limiting, and emits `auth/*` audit events.

- [`c143c24`](https://github.com/pithy-sh/pithy/commit/c143c241d879c4ae73b8533a57a65728dc7e6db7) Thanks [@kingmesal](https://github.com/kingmesal)! - Refresh-token reuse detection. Each refresh chain carries a family id, preserved across rotations. Replaying a token that a rotation already consumed revokes the whole family and denies the request — the canonical hardening for rotated refresh tokens (RFC 6819). Rotation is now race-safe: one presented token yields exactly one successor. A denied `auth/token_reuse_detected` audit event records each caught replay. A short grace window absorbs a legitimate concurrent or retried rotation, so a client double-submit is denied without signing the user out everywhere. The consumed-token ledger self-prunes past a session lifetime, so it stays bounded.

- [#65](https://github.com/pithy-sh/pithy/pull/65) [`acc057d`](https://github.com/pithy-sh/pithy/commit/acc057d375f4ae6de4f691ef37d2fc2a807aef25) Thanks [@kingmesal](https://github.com/kingmesal)! - Sign in with Facebook or GitHub — each an optional provider you enable per app, alongside Google and Apple. Same email, one account, always. A social sign-in with a verified matching email links into the existing account; an unverified GitHub email is refused, never linked or seeded. Credentials live in the secrets store, never config.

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

- [#83](https://github.com/pithy-sh/pithy/pull/83) [`b84ec9e`](https://github.com/pithy-sh/pithy/commit/b84ec9ec2b785d4756067f6fdc8c4780bf978e1e) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy ui add react` scaffolds a React 19 front end into a Worker and wires it end to end — HMR against real bindings in dev, one origin in production, and passwordless sign-in already working when auth is composed. Every route Pithy provides now declares its params, query, and body on the route itself, validated by one mechanism.
  
  Two edges change what a caller sees. Free-form params — `userId`, invite `id`, room `code`, media and session ids, email tokens — are now shape-checked and can answer 400 where they previously reached a store. And a validator on the route line runs before the handler, so a request that is both malformed and unresolvable now returns 400 where it used to return the domain's 404.
  
  One more is a behavior change worth knowing about: a **repeated** query parameter is now a 400 on any validated query. `?window=a&window=b` previously resolved to one value silently; `@hono/zod-validator`'s `query` target hands the schema an array, which a scalar field rejects.
  
  Two more become correct rather than merely different. A body Hono cannot parse at all is now a 400 instead of a 500. And `turnstile()` reads the response token off a clone of the request, so a request that passes the humanity check still reaches the handler behind it — previously the gate consumed the body and only worked when it denied.

- [`6f31178`](https://github.com/pithy-sh/pithy/commit/6f311786f8e2784d4fae7d95c9070e16e37e48c5) Thanks [@kingmesal](https://github.com/kingmesal)! - Example seeds now come as a connected cast. `@pithy-sh/core` exports `EXAMPLE_IDENTITIES` — three canonical test users — and each capability's `example` seed set references them: `auth` seeds the users, `leaderboard` their scores, `ledger` their balances, `multiplayer` a match between them, and `audit` a timeline of security events attributed to them (for the dashboard). Turn on `seed.includeExamples` and a fresh backend comes up with the same three people owning connected data across every table, not scattered rows. Each capability reads the ids from core, never from another capability, so the cast couples nothing.

### Patch Changes

- [#175](https://github.com/pithy-sh/pithy/pull/175) [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - One way to give a test a secret, in `@pithy-sh/secrets/src/test-utils/secretFixtures`.
  
  Until [#153](https://github.com/pithy-sh/pithy/issues/153) there was nothing to share, because nothing was needed. Dev resolved every secret from a plaintext binding whatever its registry said, so a test put `{"auth-session-secret": "x"}` on the worker env and the reader took it. Four capability packages learned that trick independently, and 139 tests used it. It was never a fixture: it was a product code path, bent — and [#153](https://github.com/pithy-sh/pithy/issues/153) removed it. Anyone writing a capability against this kit hit the same wall on the same day.
  
  **`seedSecrets(env, registry, values)` is the Workers-runtime answer.** It writes the real encrypted row: the same value envelope, the same AES-256-GCM envelope, the same master-key resolution, the same schema validation at the read. The code under test reads through `secretsStore` exactly as a deployed worker does, which is the point of running in workerd at all. It creates the secrets tables on first use, so a suite needs no migration step of its own, and it upserts, so a case that wants different credentials than its suite's default just seeds over them.
  
  **`stubSecrets(registry, values)` is the Node-runtime answer,** and the split is decided by the runtime rather than by taste. There is no D1 in a Node project and `SystemSecretsStore` needs one, so the resolved accessor is built in memory and installed at `configureSharedSecrets`'s `resolve` seam — a seam that exists to be replaced. A name the fixture omits stays *unresolved* rather than becoming `undefined`, so "declared but never provisioned" is expressible and reads as `secrets/not_found`.
  
  Both take the capability's own registry, and both hold a value to it: a `json` fixture is checked against the entry's schema before it is stored or resolved, so a fixture production would reject fails at the line that wrote it, naming the secret and never echoing the value.
  
  `devEncryptionKeys()` mints the `SECRETS_ENCRYPTION_KEYS` binding a seeding suite needs. It is a module of its own with no runtime imports, because a `vitest.workers.config.ts` is loaded through Node's own resolver and cannot follow this repository's extensionless specifiers — import anything heavier and the config stops loading before a single test runs.
  
  **What a package adopting this has to add.** `d1Databases: ["SECRETS"]` and a `SECRETS_ENCRYPTION_KEYS` binding on its Miniflare config, and the two entries on its `Cloudflare.Env` declaration. That is the same cost [#153](https://github.com/pithy-sh/pithy/issues/153) states for a deployed Worker, arriving in the test suite for the same reason: a `d1` secret has one home now, and tests read it from there.
  
  `turnstile`'s middleware doc no longer says the widget secret resolves from `.dev.vars` in local dev. It resolves from the row, everywhere.
  
  Nothing about any capability's behavior changes here. Everything about how its tests say "this secret has this value" does.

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

- [#254](https://github.com/pithy-sh/pithy/pull/254) [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729) Thanks [@kingmesal](https://github.com/kingmesal)! - `auth.baseURL` gets a dev form, so an HTTPS project has a working dev session.
  
  `baseURL` was one string for every environment a Worker runs in. Production is HTTPS, dev has no TLS, and `pithy add auth` scaffolds `https://api.example.com` — so every project got a dev that was broken twice and said nothing. Better Auth minted `__Secure-better-auth.session_token` from the HTTPS base URL while `pithy seed` wrote the unprefixed name, so `get-session` returned `null` and every session-gated route answered `auth/invalid_token`. And the same-origin gate held `https://api.example.com` against a browser at `http://localhost:8787`, so every mutating cookie route answered `auth/forbidden`. Neither was a mistake the adopter made, and neither logged anything to search for.
  
  `baseURL` still means one thing and it is the deployed origin. A `dev` composition now ignores it and resolves `http://<the host the request arrived at>`. A per-environment record was the obvious shape and fails on the one value it exists to hold: the dev port is assigned per Worker per run, so a written-down `dev` key is wrong the moment a second Worker starts. The request is the only thing that knows the port.
  
  The `__Secure-` assumption stops being a comment. We run no TLS locally, so a dev composition's scheme is a constant; the seed names its cookie from that constant and the instance names its cookie from the base URL resolved off it. The host and port cannot reach the name, which is what lets a seed name a cookie for a port not yet assigned.
  
  The relaxation is one condition on the environment alone, read in one function. Staging and production resolve `baseURL` verbatim, and the origin set the CSRF gate builds there is unchanged — the origin it adds is the one the configured base URL already contributed. Dev is not a wildcard either: a request whose `Origin` is a neighboring worker in the same `pithy dev` run is refused like any other.
  
  Measured against a real `wrangler dev` on a project scaffolded by `pithy init` and `pithy add auth`, at two ports, before and after.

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

- [#286](https://github.com/pithy-sh/pithy/pull/286) [`d597eb3`](https://github.com/pithy-sh/pithy/commit/d597eb3c6f07c8bb47f5c00c19f7402f8327a46d) Thanks [@kingmesal](https://github.com/kingmesal)! - Semver and address normalization are primitives now, and the kit uses them.
  
  The kit exported neither, so the first adopter wrote both. Taken up before publication, when it costs one commit rather than a deprecation.
  
  `@pithy-sh/core/src/semver/semver` is semver §11.4, once: `parseSemver`, `formatSemver`, `compareSemver`, `semverGap`. The four rules that decide a release feed's order are each one line to get wrong quietly — numeric identifiers compare numerically and alphanumerics lexically, a numeric identifier ranks *below* an alphanumeric one, a longer identifier set wins when every shared one is equal, and a stable outranks every prerelease of the same core. Numeric identifiers are compared as digit strings, not through `Number`, because above 2^53 two distinct identifiers round to the same float and `latest` becomes whatever order the rows arrived in.
  
  The CLI's update notifier uses it and stays narrow: `parseVersion` still drops the prerelease, so nobody on the stable channel is nagged about an `rc.1`. Its tests pass unmodified. It now refuses a handful of strings it used to coerce — `1.2.` was `1.2.0` and `01.2.3` was `1.2.3` — none of which a registry ever returns.
  
  `@pithy-sh/core/src/address/address` is the one rule for whether two strings are the same person. It trims and lowercases both halves, and it deliberately does **not** collapse subaddressing or dots, unicode-normalize, convert IDN, or validate — the boundary is written down in `docs/CONVENTIONS.md`, because a normalizer that quietly merges two people is worse than none. `parseAddress` sits beside it for mail headers: unwrap `Ada Lovelace <ada@example.com>`, bound it, refuse anything that is not one address, return it normalized.
  
  Five capabilities compared addresses with five copies of `trim().toLowerCase()`, and a disagreement between them presents as "the suppression list did not work" rather than as anything about addresses. `auth`, `email`, `support`, `testers` and `matchmaking` now route through the primitive. `support`'s `normalizeAddress` and `email`'s `normalizeEmail` are gone; use core's `parseAddress` and `normalizeAddress`.

- [`57c6df1`](https://github.com/pithy-sh/pithy/commit/57c6df11e5e553de8b034aba66db929dbd165c3e) Thanks [@kingmesal](https://github.com/kingmesal)! - A secret says where it comes from and how it is replaced.
  
  The registry has always known which secrets the kit cannot mint — no `devValue` — and nothing about how a human is supposed to get one. So `doctor` said *not set*, `secrets ls` said *not set*, and every client that wanted to say more carried its own table of names that went stale the moment a capability was added.
  
  Two axes, on the registry entry and mirrored into `pithy.manifest.json` as `secrets[]`, the route `devSecrets` already proved. **`origin`** is `minted`, `helped`, or `obtained`. **`rotation`** is `local`, `provider`, or `manual`. They are separate because neither follows from the other: a GitLab token is `obtained` and rotates by `provider`; an OAuth client secret is `obtained` and rotates only by a human. A Cloudflare account token is `helped` to create and `provider` to roll — one secret, two mechanisms, which is the case one axis cannot express.
  
  `SecretRecipe` is a union, not an enum, and `SECRETS_ENCRYPTION_KEYS` is why. It is minted — by `initialMasterKeyConfig` — and its value is an `EncryptionConfig`, so a recipe that knew only `random` would have failed to describe the first secret it was drafted around. `recipe: "encryptionConfig"` says both halves, and the entry still carries no `devValue`, because nothing arbitrary fills it.
  
  One axis, enforced. `defineSecretRegistry` refuses an origin without a rotation, a minted secret that does not rotate locally, a `devValue` without a random mint or a random mint without a `devValue`, and a structured mint on a text entry. `secrets()` now runs its merged registry through that check, so the master key is held to the rules every adopter's secret already was.
  
  A `documentation` link is `https:` and nothing else. `z.url()` accepts `javascript:alert(1)`, and this field is read out of `node_modules` and rendered as an anchor an operator clicks.
  
  An unrecognised issuer parses to `other` rather than failing, so a manifest written by a capability added tomorrow still renders in a client built today.
  
  Auth's four OAuth pairs now name the settings page a human goes to. Auth's session secret and email's link signing key declare the random mint they already performed. The secrets manager's Cloudflare token declares the permission groups `pithy token mint secrets` asks for, so nothing downstream repeats them.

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

- [`de57027`](https://github.com/pithy-sh/pithy/commit/de57027baf1d17e3554ba7da0821224fc2457bb1) Thanks [@kingmesal](https://github.com/kingmesal)! - Give `action` an audience, and enforce it where the boundary already is.
  
  `PithyError` classified two of its three text fields. `message` was safe to expose, `detail` was stripped by the HTTP codec, and `action` was neither — so it went to the browser with everything else. Read the ones the kit ships and what it is becomes unmistakable: `Run \`pithy vector provision\``, `Bind a D1 database named DB in wrangler.jsonc`, `Set \`name\` in pithy.config.ts`, `Take the ${rail} credentials from <provider console> and set them with \`pithy secrets set\``. That is a sentence for somebody with the project checked out, and it was being handed to whoever tripped the error.
  
  **`action` is operator-facing.** It now sits beside `detail` on `ErrorPayload` and is absent from `PublicErrorPayload`, so the wire shape has no such key to fill — the strip is a property of the schema, per code and without exception, for an adopter's own codes exactly as for the kit's. A remedy the *caller* needs has always had a field: `message`.
  
  The operator's surfaces keep it. `renderTerminal` is unchanged, and the CLI's `--json` error line now encodes through `operatorError` rather than through the HTTP codec — both drop `detail`, but they drop it for different readers, and whoever ran the command is the person who can act on a wrangler binding.
  
  Two remedies that a caller genuinely needed moved to `message`, where they are said in the open rather than carried by a field nobody had classified. Storage now answers a half-finished multipart upload with the route that resumes it, and the dev-login page — which registers only in a `dev` composition outside CI, so its browser is the developer's own — still names `pithy seed`.
  
  Also: `<config>/cloudflare.json` promised that another tenant's key is "read and written back untouched" and silently deleted a `__proto__` one. `JSON.parse` gives it an own property, the parse skips it while rebuilding the object, and the write puts back what it was handed. The read-modify-write now refuses that document rather than quietly dropping the key from a file holding a live API token.

- [`998cf04`](https://github.com/pithy-sh/pithy/commit/998cf0466a8a1ff2244feb4b643a6293b778c3cf) Thanks [@kingmesal](https://github.com/kingmesal)! - Let dev and staging sign in with the test key, without relaxing the action binding anywhere.
  
  `provisionTurnstile` wires Cloudflare's always-pass test secret into dev and staging, `@pithy-sh/auth` stacks its gate as `turnstile({ action: "login" })`, and — verified live against real siteverify — that secret answers `success: true` with **no `action` field at all**. So the binding compared `"login"` against nothing and denied every passwordless sign-in in both environments. The token was valid, siteverify said so, and the refusal came from a field the key never populates.
  
  The binding is unchanged. One exception is added, and it needs all three of: Cloudflare's own `metadata.result_with_testing_key` flag on the answer, **no** action returned, and the Worker's stamped `ENVIRONMENT` being `dev` or `staging`. An action that comes back and *differs* is still refused — that is the replay the binding exists to stop, and dev is not a place it becomes acceptable. A real widget's answer never carries the flag, so no production deployment can reach the branch however its secret is spelled.
  
  The same flag now runs the other way outside those two environments. A test key answering for a `prod` — or unstamped — Worker raises `turnstile/config` rather than passing: a secret that passes everybody on a production login page is a door, and it should be the loudest line in the log rather than a quiet 200. Production is strictly stricter than it was.
  
  **And a wrong secret stops reading as a failed challenge.** siteverify answers HTTP 400 `invalid-input-secret` for a secret it has never issued, which the fail-closed branch rendered as `turnstile/failed` (403) — an operator told that a user failed a challenge, when in truth nobody could ever pass one there. Secret-side error codes now raise `turnstile/config` (500) with an `action` line naming `pithy turnstile provision`. Both directions still deny.

- [`bd24122`](https://github.com/pithy-sh/pithy/commit/bd24122f5929736a5d993299a9a37a5cd60a3152) Thanks [@kingmesal](https://github.com/kingmesal)! - Asking for a social provider this deployment does not hold is proven with a live request again.
  
  `sign-in/social` for a provider nobody enabled answers Better Auth's own 404 `PROVIDER_NOT_FOUND`, and one that is enabled but whose credential will not read answers this kit's 503 `auth/provider_unavailable`. That distinction is [#381](https://github.com/pithy-sh/pithy/issues/381)'s whole fix, and half of it was asserted without dispatching a request. It is a live dispatch now, and the reason it was not is worth writing down, because it was not what it looked like.
  
  **It was never Better Auth, and never `onAPIError`.** Before workerd's 2026-03-03 behavior change, an `async` function that **returned** a rejected promise instead of awaiting it fired `unhandledrejection` even where the caller awaited the result and caught it — the handler is attached by the promise-adoption job, and the check ran first. Nothing was unhandled. Better Auth's `runWithEndpointContext` and `runWithRequestState` are exactly that shape, so every endpoint refusal left two phantom rejections behind and vitest counted them against the run. Measured: it reproduces with `onAPIError: { throw: true }`, without it, and with an `onError` handler alike, and it reproduces in eight lines with no Better Auth in them at all.
  
  **A deployed Pithy Worker never had this.** `pithy init` scaffolds `compatibility_date: "2026-06-01"` and `workersManager` defaults to `2026-04-07` — both past the fix. Only `@pithy-sh/auth`'s own Workers-runtime test config was still pinned at `2025-01-01`, fifteen months behind the runtime it is evidence about. It now names `unhandled_rejection_after_microtask_checkpoint` explicitly: the one behavior this suite was wrong about, rather than every change in those fifteen months at once.
  
  **If your own Worker predates 2026-03-03, you will see it.** Anyone can post a provider name, so the path is trivially reachable. Move the compatibility date past 2026-03-03, or add the flag.

- [`1fe1ace`](https://github.com/pithy-sh/pithy/commit/1fe1ace5bc31e96e8da93991531a96f8876c06bd) Thanks [@kingmesal](https://github.com/kingmesal)! - Move the `better-auth` floor past GHSA-qq9h-g4jm-xgf3.
  
  The declared floor was `^1.6.19`, inside the vulnerable range of a high-severity
  account-takeover advisory patched in 1.6.22. The kit is not itself affected —
  `emailAndPassword` is never enabled, and the attack needs it — but an adopter who
  turns it on resolves better-auth through this floor.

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

- [`b5a35bc`](https://github.com/pithy-sh/pithy/commit/b5a35bc70838c3b4d7ce277bf25b56aadecb5143) Thanks [@kingmesal](https://github.com/kingmesal)! - Adding a field to an admin response no longer takes the pane away from everyone behind.
  
  `EmailJobListItem.locale` and `AdminUserView.locale` landed as required keys — nullable, but required. For a project talking to its own Worker that costs nothing, because the two ship together. A management client is not that: it reads **other people's** Workers, each on whatever kit version it happens to be, and validates every response with the capability's own exported schema, which is the rule and the right one.
  
  So an additive field is a hard break. A customer one release behind answers with no `locale` key, `safeParse` fails, and the whole pane refuses — on the day the *dashboard* deploys, rather than on any day that customer changed anything. A column nobody asked for costs them their send log.
  
  Both are `.optional()` now, which leaves a reader the three states it genuinely has: a tag, `null` for *asked and never chose*, and absent for *this Worker cannot say*. Collapsing the last two would report every reader on an older Worker as having declined to pick a language.
  
  **It relaxes the reader and never the producer.** A Worker on this release still projects the key; the tests hold both halves, so the fix cannot quietly become a removal of the feature.
  
  The rule is now stated where someone adding a field is looking — in `CLAUDE.md` §HTTP and at the head of all eight `responses.ts` modules — and it is about these schemas rather than all of them, because a request schema has no version boundary to cross.

- [#461](https://github.com/pithy-sh/pithy/pull/461) [`067355c`](https://github.com/pithy-sh/pithy/commit/067355c9eb378744ea2f98a368a5f46a07e74fca) Thanks [@kingmesal](https://github.com/kingmesal)! - The documentation is on `pithy.sh/docs`, and the kit now says so.
  
  Every package README is a front door: what it is, `pithy add <name>`, and the link. 3,749 lines became 509. Five documents the site fully carries are retired, and the rest each carry a line naming the page that renders them.
  
  What stays, and why, is now one rule in `CONTRIBUTING.md`. A document a test reads off disk is specification rather than documentation — `docs/CLI.md`, the twenty-six command pages, `docs/NAMING.md`, `docs/I18N.md` — so it does not move. A document something here names reaches an adopter through a config error, so it stays where it is: eight under `docs/` and the per-package pages a manifest, a catalog entry or a source comment sends a reader to. `docs/BRAND.md`, `docs/CONVENTIONS.md` and `docs/STACK.md` are neither, because they are written for a contributor and the site does not render them.
  
  `docs/DEPLOY.md` is the fifth retirement and the only one that was also wrong. It said the scaffold is a single Worker with `wrangler.jsonc` at the root and that deploy falls back to it — but `templates/starter/apps/` is the scaffold and `scaffoldWorker` stamps into `apps/<name>/`, so the fallback it described has no scaffold to catch. Nothing in the repository read it; `docs/commands/deploy.md`, `docs/commands/migrate.md` and `docs/UI.md` linked to it, and all three now point at the site.
  
  The kit also exports what it contains. `docs/catalog.generated.json` names every capability, every command's flags and every error code the kit defines, so the site's docs check reads a value instead of a regular expression over TypeScript — the read that once lost `i18n` to a character class with no digits in it. CI fails on a stale one, because a stale export does not fail the site's check: it passes every page against a kit that has moved.
  
  `globalFlags` names the six flags parsed outside any command's `args` — `--help` and `--version` in both spellings, and the hidden `--pithier` and `--pithiest`. It is composed from the modules that answer them rather than listed, because the hidden pair was missed on the first pass and a list would have gone stale again on the seventh. Hidden from `--help` is not hidden from a docs check: `docs/commands/alias.md` documents both, and an export without them makes a page the kit's own tests pin read as citing flags that do not exist.
  
  `commands[].flags` carries every spelling citty answers to, not only the declared one — the camelCase form of a kebab-case name, and `--no-<name>` on a boolean. Both are citty's own behavior rather than ours, and both were false failures waiting to happen: `docs/commands/ui.md` puts `[--auth | --no-auth]` in its synopsis and `ui.ts`'s own description offers `--no-auth for the bare SPA`, so an export without it reported the most carefully written pages as the wrong ones.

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
- Updated dependencies [[`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64), [`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64), [`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64), [`bd6b339`](https://github.com/pithy-sh/pithy/commit/bd6b339d155ee5ec0746f42f5fb0e39d21a8f33d), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`bd9899e`](https://github.com/pithy-sh/pithy/commit/bd9899edc6af695a1ac795e83ff4cb073fd2d929), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`84beb3b`](https://github.com/pithy-sh/pithy/commit/84beb3b050b9f3643cfee9a11578a780cabd08df), [`35aabdd`](https://github.com/pithy-sh/pithy/commit/35aabdd1f1153ac0ccedff35f224cf9ac596daa2), [`5e93279`](https://github.com/pithy-sh/pithy/commit/5e9327927c0f59e1d94387f2880ddba0043ec600), [`30c6404`](https://github.com/pithy-sh/pithy/commit/30c6404bfe7b17821daf4ec9458b56939866aa14), [`e38b5ff`](https://github.com/pithy-sh/pithy/commit/e38b5ffefcf9a48e61a34da8811188bee3ea74c9), [`d597eb3`](https://github.com/pithy-sh/pithy/commit/d597eb3c6f07c8bb47f5c00c19f7402f8327a46d), [`984073c`](https://github.com/pithy-sh/pithy/commit/984073c9ac9d6dc9b6867d45d43eee2969b2bf76), [`e04870f`](https://github.com/pithy-sh/pithy/commit/e04870fab31169f0721e9625ef8609f66a0a9f5d), [`27be7e1`](https://github.com/pithy-sh/pithy/commit/27be7e18ec4b014ab9a45785ae34802920c7ccc0), [`7c5b11b`](https://github.com/pithy-sh/pithy/commit/7c5b11ba3c0028d6f33ab826aaae4dfb25fa52b8), [`7c5b11b`](https://github.com/pithy-sh/pithy/commit/7c5b11ba3c0028d6f33ab826aaae4dfb25fa52b8), [`a75a932`](https://github.com/pithy-sh/pithy/commit/a75a932b642026ed146f24bf63914ce6f0d8943f), [`da4525b`](https://github.com/pithy-sh/pithy/commit/da4525b6097fb2f8eca3a06b4a0e02ad66634b3d), [`550252e`](https://github.com/pithy-sh/pithy/commit/550252e8304bc1f9a6bf94d440c50f8a6b974616), [`3a75222`](https://github.com/pithy-sh/pithy/commit/3a752227e5030eb8f01668e1540a057b26cad163), [`7eef492`](https://github.com/pithy-sh/pithy/commit/7eef492699697a1c964da9d54059caef54c51ff9), [`704f8fa`](https://github.com/pithy-sh/pithy/commit/704f8faf6e94aafe115df7d74ac34b1f868b211f), [`08c317c`](https://github.com/pithy-sh/pithy/commit/08c317cd8b897be5e744c7d3483f4126f67b3b8a), [`57c6df1`](https://github.com/pithy-sh/pithy/commit/57c6df11e5e553de8b034aba66db929dbd165c3e), [`0f912a2`](https://github.com/pithy-sh/pithy/commit/0f912a2677ea731d16659cf6d3f5e98b11d3c53f), [`953ff0e`](https://github.com/pithy-sh/pithy/commit/953ff0e3939024c1c00beb95fcb900a9ac22497a), [`16115c4`](https://github.com/pithy-sh/pithy/commit/16115c463287cd9222aaa05f9658020e43ec41b7), [`973d79f`](https://github.com/pithy-sh/pithy/commit/973d79ffbd0f79ff63a2055fd41d44c4529f0a6d), [`67a367b`](https://github.com/pithy-sh/pithy/commit/67a367bb1a52e9120b86f4947e9e4c43451d54e8), [`b0275f0`](https://github.com/pithy-sh/pithy/commit/b0275f0fef37a3c6434df108958c1e2a2bc9ee1e), [`2d014a2`](https://github.com/pithy-sh/pithy/commit/2d014a29940281261a79deaba2d24a61339e3d80), [`3609c2a`](https://github.com/pithy-sh/pithy/commit/3609c2a56e7388e1931dcb52be74390df38d6472), [`1cf67d1`](https://github.com/pithy-sh/pithy/commit/1cf67d1a8f6e94be70643d6e3c4779eb0913612c), [`8eaea90`](https://github.com/pithy-sh/pithy/commit/8eaea90d1a35fd295733f8d33a04b4ce44119211), [`6ba91d8`](https://github.com/pithy-sh/pithy/commit/6ba91d8f967bd42460a81338a3629ce08b51b8a9), [`3ad79d5`](https://github.com/pithy-sh/pithy/commit/3ad79d588d0dbac87003bdbf452443775529d7a3), [`df8362f`](https://github.com/pithy-sh/pithy/commit/df8362f77007dbd9b3248785eaab0231967426ea), [`d0e1744`](https://github.com/pithy-sh/pithy/commit/d0e1744f75cd0520252d36efb7309875fe678327), [`fa29441`](https://github.com/pithy-sh/pithy/commit/fa294411c8169e47f639c92e915fb248110bac08), [`ed1d57e`](https://github.com/pithy-sh/pithy/commit/ed1d57e1befc06a795f2ddd69d5b23c0697b8b53), [`19312ab`](https://github.com/pithy-sh/pithy/commit/19312aba66567a06fa46ef3394711eadd3f8bd1e), [`e9abef5`](https://github.com/pithy-sh/pithy/commit/e9abef565cce1fba9aecfbb3d744915a80d90086), [`ffb4dfe`](https://github.com/pithy-sh/pithy/commit/ffb4dfe135a3b3bb306d9ba7a14aaa7103db14e2), [`832a853`](https://github.com/pithy-sh/pithy/commit/832a853ba486b174a39fb891d1de09b0f3a6a2c8), [`bf0994d`](https://github.com/pithy-sh/pithy/commit/bf0994d403aecd56e686d4f18d33361b02fe2dbc), [`de57027`](https://github.com/pithy-sh/pithy/commit/de57027baf1d17e3554ba7da0821224fc2457bb1), [`84e3325`](https://github.com/pithy-sh/pithy/commit/84e332579c3ce5ac2c8e0d4f5e7134a4d8105413), [`1943dc4`](https://github.com/pithy-sh/pithy/commit/1943dc442ce72a081158b65d4053707b668e7d67), [`513483b`](https://github.com/pithy-sh/pithy/commit/513483b8476fd6c32ea5e880211b869a2bb8a7cb), [`3bca514`](https://github.com/pithy-sh/pithy/commit/3bca514e9bfbe1bab8ddc62a8da622af252780ea), [`5f1dd10`](https://github.com/pithy-sh/pithy/commit/5f1dd10965494118a94ef5f0f11c1fd8726b9674), [`31542bd`](https://github.com/pithy-sh/pithy/commit/31542bd5318ab126de7fe9c1eeae0221ecaa7d6a), [`fc7f19f`](https://github.com/pithy-sh/pithy/commit/fc7f19f6a4248eef00c98d6e907a14846a99a169), [`6e3c977`](https://github.com/pithy-sh/pithy/commit/6e3c977fe0aa7d0644aeac8a07c4032b5432d764), [`fe6081a`](https://github.com/pithy-sh/pithy/commit/fe6081a7d517789e81b7772ed2dea7a56a2fb745), [`bc3c8ec`](https://github.com/pithy-sh/pithy/commit/bc3c8ec8efb26028878aaf5bac1d276ff159149e), [`cd5c150`](https://github.com/pithy-sh/pithy/commit/cd5c1504739fbf39513cd5b0dc469093007df903), [`5ff5dd1`](https://github.com/pithy-sh/pithy/commit/5ff5dd1ad98c9ab469436c7fa2425e38c0662a18), [`b1bf0fb`](https://github.com/pithy-sh/pithy/commit/b1bf0fbee38e1f2e3854b529502e8046f7327f49), [`998cf04`](https://github.com/pithy-sh/pithy/commit/998cf0466a8a1ff2244feb4b643a6293b778c3cf), [`a2a6e83`](https://github.com/pithy-sh/pithy/commit/a2a6e832b2fde486dc1dfd3fe1e47189d7b872c4), [`c008dc4`](https://github.com/pithy-sh/pithy/commit/c008dc473f016802c8baec33952564a4f83be95c), [`0e72c11`](https://github.com/pithy-sh/pithy/commit/0e72c114da84c2c327db2174eb3a091571db654e), [`52a7896`](https://github.com/pithy-sh/pithy/commit/52a7896a425163dd00c751fa9928d4b48e7b177f), [`0d14086`](https://github.com/pithy-sh/pithy/commit/0d140860f5907f04fc362f9f9e4debe2b21328e9), [`97cd84a`](https://github.com/pithy-sh/pithy/commit/97cd84ad01b94e6392de31f48eee7fcd7d23d653), [`a35e37b`](https://github.com/pithy-sh/pithy/commit/a35e37b0b5f9116ecfa633b8f8df968ce67d964d), [`7e7af9d`](https://github.com/pithy-sh/pithy/commit/7e7af9d9ff93b2692e0de920819ea12146cdb6c1), [`bc1ddf1`](https://github.com/pithy-sh/pithy/commit/bc1ddf137d253790dc74633b09cb505fb1865bd6), [`47e40ff`](https://github.com/pithy-sh/pithy/commit/47e40ff274e03100da64b87f5af190bf3025f2e4), [`52b27f7`](https://github.com/pithy-sh/pithy/commit/52b27f7f67b5741ead702323d57754f2c07a4aad), [`36a66e7`](https://github.com/pithy-sh/pithy/commit/36a66e70630552c86722c71e62783a42cc094f27), [`36a66e7`](https://github.com/pithy-sh/pithy/commit/36a66e70630552c86722c71e62783a42cc094f27), [`2ea39d9`](https://github.com/pithy-sh/pithy/commit/2ea39d946f458d78a25fa54f47584cd98a982dfc), [`2ea39d9`](https://github.com/pithy-sh/pithy/commit/2ea39d946f458d78a25fa54f47584cd98a982dfc), [`0986bda`](https://github.com/pithy-sh/pithy/commit/0986bdaac380f740c1fbc2953078f5e23137f356), [`0133b53`](https://github.com/pithy-sh/pithy/commit/0133b53ccec0eb03664bb3ff289a19f4c716d33c), [`8c90e2c`](https://github.com/pithy-sh/pithy/commit/8c90e2c5b22b5a16e8372450af0d8068cfdacd29), [`4ef5951`](https://github.com/pithy-sh/pithy/commit/4ef595178dddfc38e128f16c560cb9aa7769f1ae), [`05fb8b4`](https://github.com/pithy-sh/pithy/commit/05fb8b4c83d0cd2aa923709cc0dac00010b1971d), [`55af6d2`](https://github.com/pithy-sh/pithy/commit/55af6d2e421b8f476901e914124648e0c0ba0334), [`802513a`](https://github.com/pithy-sh/pithy/commit/802513a473828eee404b08d328a912b6b1faa8a4), [`31a7620`](https://github.com/pithy-sh/pithy/commit/31a7620a6bc5a05d43a4ec00cb4395af28fff0a5), [`2337456`](https://github.com/pithy-sh/pithy/commit/2337456baed2faba0372d19d88489eb4ad80254b), [`31dd6e9`](https://github.com/pithy-sh/pithy/commit/31dd6e935b157a5dac4d23eec9ca2f5b60b4f3b3), [`1071ace`](https://github.com/pithy-sh/pithy/commit/1071aceaad8a9d9e4acc9ac8b14c239cdc6ffe31), [`157bb56`](https://github.com/pithy-sh/pithy/commit/157bb5660cd6429c45d617ae79258b7bbcd872a3), [`3d532e5`](https://github.com/pithy-sh/pithy/commit/3d532e57051b854b15444e39d4089e7e0b7184e1), [`c9f2016`](https://github.com/pithy-sh/pithy/commit/c9f2016f3472213f9360bce740cac969f1efb632), [`8ee9a7f`](https://github.com/pithy-sh/pithy/commit/8ee9a7faa71f641bdcf362d4c05cd3cd7687c64e), [`b5a35bc`](https://github.com/pithy-sh/pithy/commit/b5a35bc70838c3b4d7ce277bf25b56aadecb5143), [`a9d0368`](https://github.com/pithy-sh/pithy/commit/a9d0368637888d18a136251e41e97de3dd08347b), [`067355c`](https://github.com/pithy-sh/pithy/commit/067355c9eb378744ea2f98a368a5f46a07e74fca), [`818a596`](https://github.com/pithy-sh/pithy/commit/818a59624d1b2fa4370cd713abb66f3bdbbc746f), [`829ead9`](https://github.com/pithy-sh/pithy/commit/829ead903f8b41574f3581d659761e88a2d56d9a), [`b9219d8`](https://github.com/pithy-sh/pithy/commit/b9219d83ab90b7bc69ede9b590f2cc7ee5855d35), [`2bfb410`](https://github.com/pithy-sh/pithy/commit/2bfb41068b43979e5ff127b20bb5193b7a724410), [`8659595`](https://github.com/pithy-sh/pithy/commit/86595955a0f190d7c8efa534c0bfed23e532b21c), [`aaaeeff`](https://github.com/pithy-sh/pithy/commit/aaaeeffce8e921e2dbf71e946768cffd1da6cace), [`bb65b40`](https://github.com/pithy-sh/pithy/commit/bb65b409a2c1fcdf262de7d39c00314ff135979c), [`dd224b1`](https://github.com/pithy-sh/pithy/commit/dd224b1aeffcb0bc9b0c105015acc5b460817d94), [`3c8ffb3`](https://github.com/pithy-sh/pithy/commit/3c8ffb30480595354e83447c8dda2e2e9611f4a1), [`0ee382b`](https://github.com/pithy-sh/pithy/commit/0ee382b9c6eafbbe42f79fd9ac225ed11bbfb03f), [`fcb9502`](https://github.com/pithy-sh/pithy/commit/fcb950247371ca44c978b600d5bc1bdbd72b93b9), [`1f6afb8`](https://github.com/pithy-sh/pithy/commit/1f6afb89661b03639018c6854616d8a26931d24b), [`c645d19`](https://github.com/pithy-sh/pithy/commit/c645d190022da1bde420d1f03c30bbd98f007234), [`c58405e`](https://github.com/pithy-sh/pithy/commit/c58405ef35bf57cbd0ddf70c5f8651bba90d6b4f), [`67d2cc4`](https://github.com/pithy-sh/pithy/commit/67d2cc4633f0fd66e328092e2aabce1dead48713), [`5668f08`](https://github.com/pithy-sh/pithy/commit/5668f0874a8df0fa9ad8477f3e1b48b46c181054), [`a4ab423`](https://github.com/pithy-sh/pithy/commit/a4ab423f07fd8d77061930c602444d5e9562d208), [`6f31178`](https://github.com/pithy-sh/pithy/commit/6f311786f8e2784d4fae7d95c9070e16e37e48c5), [`288848e`](https://github.com/pithy-sh/pithy/commit/288848e849f2aadf1f9444b3db03d94b781a0e1b), [`d74ce14`](https://github.com/pithy-sh/pithy/commit/d74ce140f5c19848eb7415d6b6ee86815107f83c), [`14ea4eb`](https://github.com/pithy-sh/pithy/commit/14ea4ebc48d29c0ee4bce102998afdadba39458f), [`af1871b`](https://github.com/pithy-sh/pithy/commit/af1871b7e467d4e69e287038deaa0023e9c94ac3), [`e92a9a0`](https://github.com/pithy-sh/pithy/commit/e92a9a0d3658745909e36d7d4c42a53716351653), [`535755a`](https://github.com/pithy-sh/pithy/commit/535755a799a16e290b745eb18cf50aba6113bbbe), [`a9fe34f`](https://github.com/pithy-sh/pithy/commit/a9fe34f7d3a1ec4bb881de3604b0f37d7ebcf982), [`f238b0a`](https://github.com/pithy-sh/pithy/commit/f238b0a63d16608bf203ffc763f800f29d535a80), [`b22db91`](https://github.com/pithy-sh/pithy/commit/b22db91d2dcd39b4c95bd53f082c98e5df952fff), [`0ad7c74`](https://github.com/pithy-sh/pithy/commit/0ad7c744a8898824e1dc9de075afec7dd81f079a), [`4b57172`](https://github.com/pithy-sh/pithy/commit/4b57172c27bf872d751f1bbe48eff412aedb9c02), [`2811006`](https://github.com/pithy-sh/pithy/commit/2811006b836a63d56002e0858ec6db697698807e), [`d42946d`](https://github.com/pithy-sh/pithy/commit/d42946d4ad2c6b78240fb99f29fb85dc5ff30ae2), [`309a384`](https://github.com/pithy-sh/pithy/commit/309a38476c57f4d33e01f67cc08f06436bf292e2), [`5dc508a`](https://github.com/pithy-sh/pithy/commit/5dc508a20d19c6e03beca35b799df8df9e772252), [`241ce03`](https://github.com/pithy-sh/pithy/commit/241ce0371d16cd9883ac7fdb7badc04247ca3a04), [`fdba68c`](https://github.com/pithy-sh/pithy/commit/fdba68c1daffe094d566b0f37ba305ca2f715f85), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`e5b8a60`](https://github.com/pithy-sh/pithy/commit/e5b8a6072612d8e0a331833c0bc6e2b7c86b9ce4), [`3133990`](https://github.com/pithy-sh/pithy/commit/3133990da6dda8af5f2d0dffc34fa919ff3564c5), [`14ea4eb`](https://github.com/pithy-sh/pithy/commit/14ea4ebc48d29c0ee4bce102998afdadba39458f), [`5d69fb5`](https://github.com/pithy-sh/pithy/commit/5d69fb57c06d6a8d28a2bce43ccc3cf6e0c04097), [`d60788a`](https://github.com/pithy-sh/pithy/commit/d60788ac98e4317368156bdac438cebd621788a2), [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6), [`16163db`](https://github.com/pithy-sh/pithy/commit/16163dbc7ef1e4a2f01410edc94253f406fcd503), [`1e8c8c7`](https://github.com/pithy-sh/pithy/commit/1e8c8c7f80ca5f3b96ad48c859c90ac264c6c3f3), [`532e438`](https://github.com/pithy-sh/pithy/commit/532e4381fe863d723734cb16841411d5d7541c52), [`96e5f51`](https://github.com/pithy-sh/pithy/commit/96e5f5120fd496665bb1019d8465183ae9e02e5a), [`24ae9cd`](https://github.com/pithy-sh/pithy/commit/24ae9cd339894399b424506902bcf7076ff6530b), [`9b5f242`](https://github.com/pithy-sh/pithy/commit/9b5f242a1e522feb1f7c04d7357bcdbc590bce9d), [`b84ec9e`](https://github.com/pithy-sh/pithy/commit/b84ec9ec2b785d4756067f6fdc8c4780bf978e1e), [`0bb29e2`](https://github.com/pithy-sh/pithy/commit/0bb29e26617e3003ea1229415b623e0bb658f205), [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6), [`20c4f6c`](https://github.com/pithy-sh/pithy/commit/20c4f6c55b628318a700840ca9584b433eeaca3d), [`3c011eb`](https://github.com/pithy-sh/pithy/commit/3c011eba0febe0f9c2a179388e48905beae17e1e), [`3a65e71`](https://github.com/pithy-sh/pithy/commit/3a65e71641d23d34a73d0b73128c7c02f0e65410), [`6f31178`](https://github.com/pithy-sh/pithy/commit/6f311786f8e2784d4fae7d95c9070e16e37e48c5), [`3a65e71`](https://github.com/pithy-sh/pithy/commit/3a65e71641d23d34a73d0b73128c7c02f0e65410)]:
  - @pithy-sh/core@0.1.0
  - @pithy-sh/secrets@0.1.0
  - @pithy-sh/turnstile@0.1.0
  - @pithy-sh/email@0.1.0
