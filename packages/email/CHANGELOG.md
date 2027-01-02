# @pithy-sh/email

## 0.13.0

### Minor Changes

- [#1154](https://github.com/pithy-sh/pithy/pull/1154) [`86230c2`](https://github.com/pithy-sh/pithy/commit/86230c27294dc312849fd45935327ffb97e186db) Thanks [@kingmesal](https://github.com/kingmesal)! - Guests can now have accounts. Turn on `methods.guest` and an app gets one on first launch, gated by attestation. Add an email later and the account keeps its id.

### Patch Changes

- Updated dependencies [[`86230c2`](https://github.com/pithy-sh/pithy/commit/86230c27294dc312849fd45935327ffb97e186db), [`f9f6d68`](https://github.com/pithy-sh/pithy/commit/f9f6d6834948e161af952ff34fbda2dfa4ad2caf)]:
  - @pithy-sh/core@0.30.0
  - @pithy-sh/secrets@0.7.2

## 0.12.1

### Patch Changes

- Updated dependencies [[`35a2f5d`](https://github.com/pithy-sh/pithy/commit/35a2f5dabe6a1280ac6a17577155bafe6983fc87), [`58b2a2e`](https://github.com/pithy-sh/pithy/commit/58b2a2e8d4fa0cf0211fcd5fff9f67e67e637463), [`6129ec7`](https://github.com/pithy-sh/pithy/commit/6129ec7ab4bb4d3c85eda1e0b8c7fdc7f1205664), [`57c5d31`](https://github.com/pithy-sh/pithy/commit/57c5d3164f9b64ae67968ee67ceed2f1cdfbcd5b), [`2ab1d46`](https://github.com/pithy-sh/pithy/commit/2ab1d46c415c5ef10c2b0406424de5dc56b38fe1)]:
  - @pithy-sh/core@0.29.0
  - @pithy-sh/secrets@0.7.1

## 0.12.0

### Minor Changes

- [#1074](https://github.com/pithy-sh/pithy/pull/1074) [`615f790`](https://github.com/pithy-sh/pithy/commit/615f7904d08e30e0b4c11d195ac81191d14254b9) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker loads each capability's routes, schemas and messages on the first request that needs them, not at startup, so it starts in a fraction of the CPU and stays well inside Cloudflare's startup limit. A capability built outside the kit hands core a loader for its routes; see the capability guide.

### Patch Changes

- Updated dependencies [[`615f790`](https://github.com/pithy-sh/pithy/commit/615f7904d08e30e0b4c11d195ac81191d14254b9), [`0520147`](https://github.com/pithy-sh/pithy/commit/05201479b4e0201f8b68d6333e41e0a96d526d5b)]:
  - @pithy-sh/core@0.28.0
  - @pithy-sh/secrets@0.7.0

## 0.11.2

### Patch Changes

- Updated dependencies [[`eb4e770`](https://github.com/pithy-sh/pithy/commit/eb4e770abd44b560388981e025e773b840597e7b), [`74567f8`](https://github.com/pithy-sh/pithy/commit/74567f80ddd562412af53ec1910deb9200f06235), [`29cccdf`](https://github.com/pithy-sh/pithy/commit/29cccdfa2f85a55d6216616c548069e1fb5bf708), [`d6293f6`](https://github.com/pithy-sh/pithy/commit/d6293f63802dc0414abcde48bff62bc36f41bc7c)]:
  - @pithy-sh/core@0.27.0
  - @pithy-sh/secrets@0.6.15

## 0.11.1

### Patch Changes

- Updated dependencies [[`334ffe3`](https://github.com/pithy-sh/pithy/commit/334ffe39d4f28c12d6c80b40327df60f46011e50)]:
  - @pithy-sh/core@0.26.0
  - @pithy-sh/secrets@0.6.14

## 0.11.0

### Minor Changes

- [#1046](https://github.com/pithy-sh/pithy/pull/1046) [`0d3be61`](https://github.com/pithy-sh/pithy/commit/0d3be612809df0f37e3f40428a9aa89e2326fa73) Thanks [@kingmesal](https://github.com/kingmesal)! - A purge's retain basis can name a catalog key, so the export tells each person why their rows were kept in their own language. The kit's own bases ship in English and Spanish.

### Patch Changes

- Updated dependencies [[`928aeb1`](https://github.com/pithy-sh/pithy/commit/928aeb17d5eafba2751b902bdc6abad416cfe56e), [`0d3be61`](https://github.com/pithy-sh/pithy/commit/0d3be612809df0f37e3f40428a9aa89e2326fa73)]:
  - @pithy-sh/core@0.25.0
  - @pithy-sh/secrets@0.6.13

## 0.10.7

### Patch Changes

- Updated dependencies [[`5e09159`](https://github.com/pithy-sh/pithy/commit/5e09159dd34e845573a4f555afdb4f5f01443c86)]:
  - @pithy-sh/core@0.24.0
  - @pithy-sh/secrets@0.6.12

## 0.10.6

### Patch Changes

- Updated dependencies [[`6889209`](https://github.com/pithy-sh/pithy/commit/6889209c48ef9df9e1511432fe1b070d98f57af7), [`197657e`](https://github.com/pithy-sh/pithy/commit/197657e0bf1f60f656291c6f03e70991bcc90838)]:
  - @pithy-sh/core@0.23.0
  - @pithy-sh/secrets@0.6.11

## 0.10.5

### Patch Changes

- Updated dependencies [[`f981136`](https://github.com/pithy-sh/pithy/commit/f98113667b52e62adb3c87fb9afc0da20dc00719), [`684b598`](https://github.com/pithy-sh/pithy/commit/684b5988cf7f067907ca917b0aa3a160201b19cd), [`358f6c4`](https://github.com/pithy-sh/pithy/commit/358f6c425d916a3976a6dd909f930d2bbd17ec88)]:
  - @pithy-sh/core@0.22.0
  - @pithy-sh/secrets@0.6.10

## 0.10.4

### Patch Changes

- [#990](https://github.com/pithy-sh/pithy/pull/990) [`dfb0986`](https://github.com/pithy-sh/pithy/commit/dfb09868bc6650779ed618f6a0837e92134de907) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy add` writes the test bindings a capability needs, so the first Workers test after `pithy add secrets` passes.
- Updated dependencies [[`dfb0986`](https://github.com/pithy-sh/pithy/commit/dfb09868bc6650779ed618f6a0837e92134de907), [`5504976`](https://github.com/pithy-sh/pithy/commit/5504976482aeaea000fa212524f0353a27310da1), [`95d7e43`](https://github.com/pithy-sh/pithy/commit/95d7e43fc18408e915e57d3f7512b0d7af56abe4)]:
  - @pithy-sh/core@0.21.0
  - @pithy-sh/secrets@0.6.9

## 0.10.3

### Patch Changes

- [#979](https://github.com/pithy-sh/pithy/pull/979) [`492ecbd`](https://github.com/pithy-sh/pithy/commit/492ecbdaa630c332b3722e9184e4b5f3e4ac092f) Thanks [@kingmesal](https://github.com/kingmesal)! - Email's bounce handler and support's inbound parser run on postal-mime 4.0.8, and the bounce classifier matches a Message-ID within one line, so crafted mail no longer costs quadratic CPU.
  
  Security: A message with a header of many RFC 2047 encoded words made email's bounce handler and support's inbound parser spend quadratic CPU, and a bounce body of unclosed Message-ID lines did the same to the bounce classifier, so anyone who could send the app mail could stall the Worker that received it.
- Updated dependencies [[`2017338`](https://github.com/pithy-sh/pithy/commit/2017338ad931cfb25abcf5934ca32a02d57d5ff5)]:
  - @pithy-sh/core@0.20.1
  - @pithy-sh/secrets@0.6.8

## 0.10.2

### Patch Changes

- [#971](https://github.com/pithy-sh/pithy/pull/971) [`9890353`](https://github.com/pithy-sh/pithy/commit/98903531e255a9a5050d8a74983f9c6fd07c2791) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker that owns its database gets its own capability hosts, so its email sends and its audit chain is checkpointed.
  
  Security: A Worker that owned its database never had its audit chain checkpointed, so a change to its audit rows went undetected.
- Updated dependencies [[`9890353`](https://github.com/pithy-sh/pithy/commit/98903531e255a9a5050d8a74983f9c6fd07c2791), [`8193d4f`](https://github.com/pithy-sh/pithy/commit/8193d4f7a5ef0d5294f7b639f0d289dcd35dc050)]:
  - @pithy-sh/core@0.20.0
  - @pithy-sh/secrets@0.6.8

## 0.10.1

### Patch Changes

- Updated dependencies [[`bc72a45`](https://github.com/pithy-sh/pithy/commit/bc72a45f5ea7119daa21b8d27aa15fbc454d23a3), [`f48bc27`](https://github.com/pithy-sh/pithy/commit/f48bc27b3c00462a0dbd0b071fbe088e5ff38381)]:
  - @pithy-sh/core@0.19.0
  - @pithy-sh/secrets@0.6.7

## 0.10.0

### Minor Changes

- [#938](https://github.com/pithy-sh/pithy/pull/938) [`ba1da3c`](https://github.com/pithy-sh/pithy/commit/ba1da3c323707f52d04831399685167df4be61ab) Thanks [@kingmesal](https://github.com/kingmesal)! - Looking up one address on the suppression list, or the connections one person authorized, is now a POST with the address in the body, so it never lands in a request log. The listings now refuse the old `?email=` and `?principal=`.
  
  Security: An email address looked up through `GET /email/suppressions?email=`, or a principal through `GET /control-plane/connections?principal=`, was written to the customer's request logs, Workers observability and any proxy in between as a query parameter.

- [#939](https://github.com/pithy-sh/pithy/pull/939) [`c286341`](https://github.com/pithy-sh/pithy/commit/c28634177e572427971b44afde974c5ebdb27ac1) Thanks [@kingmesal](https://github.com/kingmesal)! - Every tracked link email mints is now sealed, an unsubscribe link opens a page whose button opts out with any reason in the form body, and the code screen keeps the address out of its URL, so no request log learns who a link was for.
  
  Security: The recipient's email address rode in every click, open and unsubscribe URL as decodable base64url, the recipient's opt-out reason in the unsubscribe query string, and the address in the OTP screen's query string, so each was written to the customer's request logs.

### Patch Changes

- [#940](https://github.com/pithy-sh/pithy/pull/940) [`7225148`](https://github.com/pithy-sh/pithy/commit/72251485c7be6669f3eabd96882d9ad75ebc17e3) Thanks [@kingmesal](https://github.com/kingmesal)! - Searching the users or the support inbox, and the reason an operator gives for a user export or an invitation listing, now travel in a POST body, never a URL, so nothing a person types lands in a request log. The user listing refuses the old `?search=`, and the GET forms of the inbox search, the export and the invitation listing are gone. Run `pithy dashboard connect` from this CLI or newer: an older one reads the new POST reads as writes and leaves their scopes out of the default grant.
  
  Security: A search term typed into the users or support search on the control plane, often a person's email address, and the free-text reason given for a user export or an invitation listing, were written to the customer's request logs, Workers observability and any proxy in between as query parameters.
- Updated dependencies [[`ba1da3c`](https://github.com/pithy-sh/pithy/commit/ba1da3c323707f52d04831399685167df4be61ab), [`c286341`](https://github.com/pithy-sh/pithy/commit/c28634177e572427971b44afde974c5ebdb27ac1), [`7225148`](https://github.com/pithy-sh/pithy/commit/72251485c7be6669f3eabd96882d9ad75ebc17e3)]:
  - @pithy-sh/core@0.18.0
  - @pithy-sh/secrets@0.6.6

## 0.9.0

### Minor Changes

- [#931](https://github.com/pithy-sh/pithy/pull/931) [`5903449`](https://github.com/pithy-sh/pithy/commit/59034492338eabacb174ba022f30387ccbf342ee) Thanks [@kingmesal](https://github.com/kingmesal)! - Admin lists filter by state, type, template, category, action prefix and more on the server.

- [#920](https://github.com/pithy-sh/pithy/pull/920) [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7) Thanks [@kingmesal](https://github.com/kingmesal)! - Support replies come from the inbox the customer wrote to, under the name of the person who answered.

- [#920](https://github.com/pithy-sh/pithy/pull/920) [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy support provision` routes each environment's inbound support address to its Worker by itself, finding the zone from the address.

### Patch Changes

- [#923](https://github.com/pithy-sh/pithy/pull/923) [`d76c6c7`](https://github.com/pithy-sh/pithy/commit/d76c6c707813f114ffd6b51b7283401cfcfd3d85) Thanks [@kingmesal](https://github.com/kingmesal)! - A Worker that composes more than one inbound mail handler stores its mail again, and a failure in any of them now logs the error it hit.
- Updated dependencies [[`d76c6c7`](https://github.com/pithy-sh/pithy/commit/d76c6c707813f114ffd6b51b7283401cfcfd3d85), [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7), [`9ce5fe8`](https://github.com/pithy-sh/pithy/commit/9ce5fe8932d8fd1ae6cc0fb966ad7ec226cfa0f7), [`46fa66b`](https://github.com/pithy-sh/pithy/commit/46fa66bebccd5992912f37a55e24b61e6b88923a)]:
  - @pithy-sh/core@0.17.0
  - @pithy-sh/secrets@0.6.5

## 0.8.2

### Patch Changes

- Updated dependencies [[`6a5d5ef`](https://github.com/pithy-sh/pithy/commit/6a5d5ef729b693894e8cc09e298439364bb15cd9)]:
  - @pithy-sh/core@0.16.0
  - @pithy-sh/secrets@0.6.4

## 0.8.1

### Patch Changes

- Updated dependencies [[`95122de`](https://github.com/pithy-sh/pithy/commit/95122dee96200ae3c01dffa2d6959be63efe01a1)]:
  - @pithy-sh/core@0.15.0
  - @pithy-sh/secrets@0.6.3

## 0.8.0

### Minor Changes

- [#858](https://github.com/pithy-sh/pithy/pull/858) [`7a1664c`](https://github.com/pithy-sh/pithy/commit/7a1664c445e6f84fc5ab55c1b30c8ec2e73fe426) Thanks [@kingmesal](https://github.com/kingmesal)! - Record consent the way a regulator asks to see it, from a checkbox to a signed authorization with its exact document and expiry, for visitors and accounts alike, and email's tracking and marketing mail follow it automatically.

- [#843](https://github.com/pithy-sh/pithy/pull/843) [`13f8764`](https://github.com/pithy-sh/pithy/commit/13f876492403babf162d46207503832d4f61fb59) Thanks [@kingmesal](https://github.com/kingmesal)! - Every capability that holds rows about a person now erases them on a purge and answers for them in an export, or says it keeps them and why.

- [#864](https://github.com/pithy-sh/pithy/pull/864) [`6521c97`](https://github.com/pithy-sh/pithy/commit/6521c97975d328dd2fd023e0a378e934348ea4ce) Thanks [@kingmesal](https://github.com/kingmesal)! - Your record of processing activities, the GDPR Article 30 document, now comes from your Worker: every purpose, the data it uses, its legal basis, who receives it, and how long it's kept.

### Patch Changes

- [#855](https://github.com/pithy-sh/pithy/pull/855) [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy` now ships an MCP server, so an agent can administer your Pithy application through the same scoped, audited control-plane seam the dashboard uses, with its tools discovered from what your Worker composes, on your machine with its own key or in CI with no key at all.

- [#855](https://github.com/pithy-sh/pithy/pull/855) [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45) Thanks [@kingmesal](https://github.com/kingmesal)! - Every control-plane scope now says what kind of operation it is, so a management client can cap what an agent is granted, and a management client or `pithy dashboard connections --principal` can find and revoke everything one person authorized.
- Updated dependencies [[`a0330f0`](https://github.com/pithy-sh/pithy/commit/a0330f072bba28704301326f0b605e76a2fe6278), [`aa818f4`](https://github.com/pithy-sh/pithy/commit/aa818f4aac8ef6df09a074ff14b7dfc839606694), [`0eb6eab`](https://github.com/pithy-sh/pithy/commit/0eb6eab0df433d420cd95e0d27f0be4a6ec7c582), [`24b1744`](https://github.com/pithy-sh/pithy/commit/24b17441d5dc9e75e123bf2da631aa8e657f1e0e), [`b0bccd8`](https://github.com/pithy-sh/pithy/commit/b0bccd8fbfae8cc5750013341bc102f99afc57fa), [`7a1664c`](https://github.com/pithy-sh/pithy/commit/7a1664c445e6f84fc5ab55c1b30c8ec2e73fe426), [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45), [`204b5d5`](https://github.com/pithy-sh/pithy/commit/204b5d5a8f7a901a65a83eaecc6303196709fcdc), [`f04d818`](https://github.com/pithy-sh/pithy/commit/f04d818b2e498ddfc1b44eac707c51e7044634fb), [`df62262`](https://github.com/pithy-sh/pithy/commit/df622624dac2ad6b004b9e0d429ff1e701db3902), [`feb73e7`](https://github.com/pithy-sh/pithy/commit/feb73e7a55abe40485a689b5904430821e56f0c3), [`26bf2fe`](https://github.com/pithy-sh/pithy/commit/26bf2fed4e26b6c76d60f6c506c41e64ecbf6e0b), [`3a456ed`](https://github.com/pithy-sh/pithy/commit/3a456ed706627141ccfe270da09bcea0299e724d), [`2ca1808`](https://github.com/pithy-sh/pithy/commit/2ca18087e6ceba9cd4cc922df79559f4643f139e), [`97f7306`](https://github.com/pithy-sh/pithy/commit/97f73068fe9db8f2507590ac7c4fe7ef6b9dd16d), [`a51af92`](https://github.com/pithy-sh/pithy/commit/a51af92658b7dd8e3d2c6ef503d1647118240c78), [`13f8764`](https://github.com/pithy-sh/pithy/commit/13f876492403babf162d46207503832d4f61fb59), [`8c0081b`](https://github.com/pithy-sh/pithy/commit/8c0081be974673196052fadc7de1b455bb1bb523), [`6521c97`](https://github.com/pithy-sh/pithy/commit/6521c97975d328dd2fd023e0a378e934348ea4ce), [`3bf6b34`](https://github.com/pithy-sh/pithy/commit/3bf6b3483ee1f6cbf1b8e9cd96f57a557b336ca1), [`10eb7b1`](https://github.com/pithy-sh/pithy/commit/10eb7b1d5e1c61efbce076a31abd3f77021d59a7), [`536284d`](https://github.com/pithy-sh/pithy/commit/536284d87ac654d28f5d2fcc14332cf0bb2b3d45), [`1fcd6fb`](https://github.com/pithy-sh/pithy/commit/1fcd6fbae42500854f325c230ae5ea5c71813728)]:
  - @pithy-sh/core@0.14.0
  - @pithy-sh/secrets@0.6.2

## 0.7.0

### Minor Changes

- [#809](https://github.com/pithy-sh/pithy/pull/809) [`4ea8960`](https://github.com/pithy-sh/pithy/commit/4ea8960e54418748aea3ac5864ec61c7573ce4a3) Thanks [@kingmesal](https://github.com/kingmesal)! - Suspend, reinstate or delete an organization, with the same window and restore a user gets. A member of other organizations keeps those: the suspended one simply stops being theirs.

- [#807](https://github.com/pithy-sh/pithy/pull/807) [`afe98cc`](https://github.com/pithy-sh/pithy/commit/afe98cc0686356fe7b5267cbc39ca452df0242b6) Thanks [@kingmesal](https://github.com/kingmesal)! - Administer a membership from the control plane: add or remove a member, change a role, force ownership when the owner is gone, fix an invitation, and hold a seat limit. Every one takes a reason and lands in the trail.

### Patch Changes

- Updated dependencies [[`b9d0453`](https://github.com/pithy-sh/pithy/commit/b9d0453e25c61d80eece0d8a08ac9d25c8bbadea), [`4ea8960`](https://github.com/pithy-sh/pithy/commit/4ea8960e54418748aea3ac5864ec61c7573ce4a3), [`afe98cc`](https://github.com/pithy-sh/pithy/commit/afe98cc0686356fe7b5267cbc39ca452df0242b6), [`b576f58`](https://github.com/pithy-sh/pithy/commit/b576f58fcda3962faeae75ec04ec37f8c1947f41)]:
  - @pithy-sh/core@0.13.0
  - @pithy-sh/secrets@0.6.1

## 0.6.0

### Minor Changes

- [#800](https://github.com/pithy-sh/pithy/pull/800) [`69b84a8`](https://github.com/pithy-sh/pithy/commit/69b84a8d9b9016969ff317825e398a739fb525c3) Thanks [@kingmesal](https://github.com/kingmesal)! - An account can be suspended or deleted, and the kit enforces it: two error codes a client can render, scoped control-plane grants, a recorded history, and the screens and mail to match.

- [#803](https://github.com/pithy-sh/pithy/pull/803) [`fc57559`](https://github.com/pithy-sh/pithy/commit/fc5755924da66f7b01c818084d21ff91ae10602c) Thanks [@kingmesal](https://github.com/kingmesal)! - Mark a field `pii`, `phi`, `secret`, or `pci` and it can no longer reach a log, an audit record, or an error detail — the call stops compiling, and `redact` gives you the masked view instead. Declare your classes with `pithy privacy enable` and `console` closes, deploys refuse to ship past it, and your control plane reports exactly which schemas and fields hold what — derived from the running code, so unmarking a field is a change leadership can see. `pithy privacy scan` suggests what to mark. It never decides for you.

### Patch Changes

- Updated dependencies [[`69b84a8`](https://github.com/pithy-sh/pithy/commit/69b84a8d9b9016969ff317825e398a739fb525c3), [`2ec361e`](https://github.com/pithy-sh/pithy/commit/2ec361e9ab36d3f9a2907e0d5ca14d78914e3d3b), [`fc57559`](https://github.com/pithy-sh/pithy/commit/fc5755924da66f7b01c818084d21ff91ae10602c)]:
  - @pithy-sh/core@0.12.0
  - @pithy-sh/secrets@0.6.0

## 0.5.0

### Minor Changes

- [#781](https://github.com/pithy-sh/pithy/pull/781) [`8b9c185`](https://github.com/pithy-sh/pithy/commit/8b9c185a6a9ca6f4a0cbfcdb89632cd0091fc65e) Thanks [@kingmesal](https://github.com/kingmesal)! - Name your tiers and say what they buy. Declare each entitlement once — display name, numbered quotas, boolean features — and read an allowance with `quota()` without knowing which plan the caller is on. Shade any number for one customer from the control plane without taking them off their plan, with a reason on the record and a ceiling you set, or grant one subject the whole product with `unrestricted`, which keeps meaning everything as you add more. The kit counts and refuses what it already stores: emails, bytes, media. Or bill by a count your code owns — payments reports it to the store each period, or each day at its peak, and never tries to count your members for you.

- [#783](https://github.com/pithy-sh/pithy/pull/783) [`61a99b9`](https://github.com/pithy-sh/pithy/commit/61a99b9457abaf150a4b0603b1ce597d1a72f489) Thanks [@kingmesal](https://github.com/kingmesal)! - A secret that declares how often it rotates now rotates on that schedule, and retires its old version only once nothing still needs it.

### Patch Changes

- [#792](https://github.com/pithy-sh/pithy/pull/792) [`e7f84b3`](https://github.com/pithy-sh/pithy/commit/e7f84b35d35c2cab5fbd9429e23bbf9ca6fd3bf7) Thanks [@kingmesal](https://github.com/kingmesal)! - Deprovisioning email, secrets, support, storage, media or testers now deletes the Workflows it provisioned instead of leaving them in the account.
- Updated dependencies [[`27d8d53`](https://github.com/pithy-sh/pithy/commit/27d8d5376b755f91496df325815f3239716e4de7), [`68bc375`](https://github.com/pithy-sh/pithy/commit/68bc3754d340acfd495fb8bd28466c27fd5ed1ba), [`5a8fc16`](https://github.com/pithy-sh/pithy/commit/5a8fc166fdfdc0c8a7b157a9b7f76fab2fcee7e6), [`e7f84b3`](https://github.com/pithy-sh/pithy/commit/e7f84b35d35c2cab5fbd9429e23bbf9ca6fd3bf7), [`dcb2d74`](https://github.com/pithy-sh/pithy/commit/dcb2d74b58a0ec7a6ca706b2608839d10d686862), [`f0a13c6`](https://github.com/pithy-sh/pithy/commit/f0a13c65956bf8f58e91c7751362bbcd5c57db04), [`6978c6d`](https://github.com/pithy-sh/pithy/commit/6978c6d10dc231a6f0b9fe114902433bc209f031), [`8b9c185`](https://github.com/pithy-sh/pithy/commit/8b9c185a6a9ca6f4a0cbfcdb89632cd0091fc65e), [`1c9c17d`](https://github.com/pithy-sh/pithy/commit/1c9c17d41cb1661cb86b5ad392bad70f5d786caf), [`fc5ccac`](https://github.com/pithy-sh/pithy/commit/fc5ccac1e8d19689216c8b97db9624bd0e5b6203), [`ae158a1`](https://github.com/pithy-sh/pithy/commit/ae158a1e3103577de9f9e3fb55d7727b4851ef54), [`61a99b9`](https://github.com/pithy-sh/pithy/commit/61a99b9457abaf150a4b0603b1ce597d1a72f489), [`e75c46c`](https://github.com/pithy-sh/pithy/commit/e75c46c5cea94b8f9175a68b5027324ba89a8155), [`1f6517f`](https://github.com/pithy-sh/pithy/commit/1f6517f82c431a61edbe05c46ebb2397fd529dd6), [`1fd60e4`](https://github.com/pithy-sh/pithy/commit/1fd60e43b8dc6947e1e12551981924725894f303), [`30c0c5a`](https://github.com/pithy-sh/pithy/commit/30c0c5ab52e89c535f4dd92d64a66320850480b8), [`e79ccba`](https://github.com/pithy-sh/pithy/commit/e79ccbab8a85dc3b51d0ffd13a082563aa548c9b)]:
  - @pithy-sh/core@0.11.0
  - @pithy-sh/secrets@0.5.0

## 0.4.0

### Minor Changes

- [#740](https://github.com/pithy-sh/pithy/pull/740) [`2a4e096`](https://github.com/pithy-sh/pithy/commit/2a4e0960fc4d6417f12de30a6b8fe6b7920d16c7) Thanks [@kingmesal](https://github.com/kingmesal)! - Pithy can be built on by an agent team. `/plugin install pithy@pithy` adds one to Claude Code, a server, a web client, a mobile client and a runner, each on the model you choose, and when it finds something the kit cannot do, it files the issue. Every route now has a published OpenAPI contract, so a client in any language calls Pithy the same way.

- [#710](https://github.com/pithy-sh/pithy/pull/710) [`c9606a3`](https://github.com/pithy-sh/pithy/commit/c9606a3bfbc2924a2530470e6676547ffabd8669) Thanks [@kingmesal](https://github.com/kingmesal)! - The CLI is built for agents now. It never prompts when told not to, describes every command with `pithy schema`, exits with a code that says what to do next, and plans before it changes anything. Failures exit 2 to 5 by kind, so test for non-zero, not 1.

### Patch Changes

- [#716](https://github.com/pithy-sh/pithy/pull/716) [`add483b`](https://github.com/pithy-sh/pithy/commit/add483bca549b18ff370f69c7b4308e4fd725727) Thanks [@kingmesal](https://github.com/kingmesal)! - Every command an error or a report names now runs as written, and every `provision --json` ends in one outcome.
  
  One builder, checked against the CLI's own command catalog, spells every `pithy` command an error, a report or a `fix` names: it names the Worker by its `apps/` directory, carries `--with-prerequisites` and the `--set` an option with no default needs, keeps the flags and values a rerun was given — `--json` included, and a caller's value shell-quoted exactly as it was passed, never refused as a placeholder — and never hands over a destructive or production command as a `fix` — that is said as a person's decision instead. A project with no Worker is told to create one first rather than handed a `pithy add` it would refuse.
  
  `pithy secrets provision` provisions every environment, production included, so it is never a `fix` either. `pithy doctor --json` gives `secretBindings.missing[].fix` as `null` for a value the kit composes, and `provision --json` carries `pendingSecretsRemedy` as that decision rather than as a command to run.
  
  `email`, `media`, `payments`, `storage`, `support` and `testers` `provision --json` now end in one outcome. A run that provisioned no environment writes only its error line, on stderr, and exits 3. Stdout is empty, where it used to carry a report. A run that went ahead writes only its report, and the report now carries `exitCode`. A script that read the report after an all-skipped run reads the error line instead.
- Updated dependencies [[`831e3f4`](https://github.com/pithy-sh/pithy/commit/831e3f4cf5e336094bf8f24ef74506bfda5f0282), [`2bcc71a`](https://github.com/pithy-sh/pithy/commit/2bcc71a229e96536a734e9db12ea901d58abbbc4), [`2a4e096`](https://github.com/pithy-sh/pithy/commit/2a4e0960fc4d6417f12de30a6b8fe6b7920d16c7), [`63dab50`](https://github.com/pithy-sh/pithy/commit/63dab50808d8a18a75bc281e4867e3c78b446bfb), [`c91dfae`](https://github.com/pithy-sh/pithy/commit/c91dfae2a3674835e5f222ac34f32d8976371fef), [`add483b`](https://github.com/pithy-sh/pithy/commit/add483bca549b18ff370f69c7b4308e4fd725727), [`c9606a3`](https://github.com/pithy-sh/pithy/commit/c9606a3bfbc2924a2530470e6676547ffabd8669)]:
  - @pithy-sh/core@0.10.0
  - @pithy-sh/secrets@0.4.0

## 0.3.11

### Patch Changes

- Updated dependencies [[`5a9588d`](https://github.com/pithy-sh/pithy/commit/5a9588db35a3c9bcb023f0065cec268238794f9a), [`53b2ec9`](https://github.com/pithy-sh/pithy/commit/53b2ec9cd66f7c54d7d3df82d18c9d41d6cb70f1)]:
  - @pithy-sh/core@0.9.0
  - @pithy-sh/secrets@0.3.2

## 0.3.10

### Patch Changes

- Updated dependencies [[`b9c624f`](https://github.com/pithy-sh/pithy/commit/b9c624fa227f23dbc97545a03544ef1af5bba182)]:
  - @pithy-sh/core@0.8.0
  - @pithy-sh/secrets@0.3.1

## 0.3.9

### Patch Changes

- Updated dependencies [[`aa8b18a`](https://github.com/pithy-sh/pithy/commit/aa8b18a99f9cb17486d34880e83c9b874f6c202d)]:
  - @pithy-sh/secrets@0.3.0

## 0.3.8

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

## 0.3.7

### Patch Changes

- [#629](https://github.com/pithy-sh/pithy/pull/629) [`0af7119`](https://github.com/pithy-sh/pithy/commit/0af7119842e77db3cf3b45bb982660e502b86313) Thanks [@kingmesal](https://github.com/kingmesal)! - Every capability reports the package that supplies it, beside the version it already reported. `GET /control-plane/manifest` carried a version per capability and no package name, and a version is only actionable joined against a release feed keyed by package — so a client had to derive one from the capability's name. `@pithy-sh/<name>` is right for most capabilities and wrong for the one that matters: the seam is named `controlplane` and ships inside `@pithy-sh/core`, so the guess asked about a package that has never been published, the join came back empty, and empty is indistinguishable from *up to date* for the most frequently released package in the feed. Each capability now sets `package` from its own generated `PACKAGE_NAME`, stamped from its own `package.json` — never derived from `name` by the framework, because a capability name and a package name are different kinds of thing and one package may ship more than one capability. `package` and `version` are null together, which is the adopter's own `app` capability: a name, no package, no version. The field is optional on the wire, so a manifest produced by a Worker deployed before this parses whole and reads as null, and a client falls back to whatever it guessed before rather than losing every pane over one key. A repo-wide gate enumerates the capability packages from the source tree and fails when one declares a package that is not its own `package.json` name, or reads the constant from a sibling. That second half asks where the import lands — it resolves the specifier against the capability's own directory and requires the result to be that package's `src/version.generated` — rather than matching the spellings a well-behaved import has. Matching shape cannot hold this claim: `.` is an ordinary character in a directory name, so a `..` segment is indistinguishable from a descent, and `../../core/src/version.generated` satisfies every pattern written to exclude exactly it.
- Updated dependencies [[`0af7119`](https://github.com/pithy-sh/pithy/commit/0af7119842e77db3cf3b45bb982660e502b86313)]:
  - @pithy-sh/core@0.7.3
  - @pithy-sh/secrets@0.2.6

## 0.3.6

### Patch Changes

- [#610](https://github.com/pithy-sh/pithy/pull/610) [`2463acf`](https://github.com/pithy-sh/pithy/commit/2463acf1aa5f8daed37cfbc378fce9edd77afe69) Thanks [@kingmesal](https://github.com/kingmesal)! - A setting with a closed set of values offers them.
  
  `email`'s `theme` and `devDelivery`, `media`'s `recordStore` and `storage`'s `defaultVisibility` are each a `z.enum` in the capability's config and were free text at `pithy add`. Nothing declared the values, so nothing could offer them: the prompt asked for a string, `--set devDelivery=simulater` wrote the typo into `pithy.config.ts`, and the capability refused to load at the next command that read it. All four declare their values now, and a gate holds every manifest option to the enum behind it.

## 0.3.5

### Patch Changes

- [#604](https://github.com/pithy-sh/pithy/pull/604) [`fc8e142`](https://github.com/pithy-sh/pithy/commit/fc8e142e382e3257e2da800869d958ec20c360d1) Thanks [@kingmesal](https://github.com/kingmesal)! - A Secrets Store binding is its key in SCREAMING_SNAKE_CASE.
  
  `pithy secrets provision` wrote `"binding": "email-link-signing-key"` into `wrangler.jsonc`. A binding is an environment name, and environment names are capitals. The kit read and wrote a `cf-secrets-store` secret's registry key as its binding, verbatim, which went unnoticed while every such key happened to be in capitals — until [#596](https://github.com/pithy-sh/pithy/issues/596) moved the kebab-case link-signing key into the store.
  
  `secretBindingName` in `@pithy-sh/secrets` derives the binding now: every character that is not an ASCII letter or digit becomes `_`, then the whole is uppercased. `email-link-signing-key` binds as `EMAIL_LINK_SIGNING_KEY`, and `CLOUDFLARE_API_TOKEN` as itself. No word boundary is guessed, so a camelCase key is not split. The stanza writer, doctor's stanza check, the runtime reader, `.dev.vars` generation and the email host's template and env schema all go through it. The Secrets Store entry keeps the key's name: `<project>-<env>-email-link-signing-key`.
  
  `defineSecretRegistry` and `aggregateSecretRegistries` refuse two store secrets that derive one binding, and a key whose binding would start with a digit. Two Workers whose secrets derive one binding get neither value in `.dev.vars`, and `pithy dev` names both secrets and both Workers. `pithy provision --json` and doctor's `secretBindings` findings carry the `secret` beside its `binding`, and a remedy names `pithy secrets create <secret>`.
- Updated dependencies [[`fc8e142`](https://github.com/pithy-sh/pithy/commit/fc8e142e382e3257e2da800869d958ec20c360d1)]:
  - @pithy-sh/secrets@0.2.5

## 0.3.4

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

- [#601](https://github.com/pithy-sh/pithy/pull/601) [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f) Thanks [@kingmesal](https://github.com/kingmesal)! - A remedy names only flags its command has.
  
  The email host's boot and `pithy doctor` messages said `Run pithy secrets provision --env <env>.` for both host secrets, and `Run pithy email provision --env <env>.` for every binding and var. `pithy doctor`'s missing-suppression-list finding named `pithy email provision --env prod`, and `pithy deploy --kit` named `pithy <capability> provision --env <env>` for a skipped kit Worker. None of those commands takes `--env`. citty ignored a flag a command did not declare, so an operator who typed `--env staging` provisioned every declared environment, production included, believing they had named one. The CLI refuses such a flag now, so a remedy naming one fails rather than misleads.
  
  Each now names the command as it runs: `pithy secrets provision`, `pithy email provision`, `pithy <capability> provision`. `docs/commands/deploy.md` and `docs/commands/secrets.md` say the same.
  
  The gate that holds action lines to the CLI read two packages and one key. It reads every package now: command names from every `action:` and host-env `command:`, flags from every string literal and every command page's prose.

- [#601](https://github.com/pithy-sh/pithy/pull/601) [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f) Thanks [@kingmesal](https://github.com/kingmesal)! - `email-link-signing-key` is a Secrets Store entry per environment, and a link verifies only where it was minted.
  
  It was an encrypted row in each environment's D1 vault, declared `global`. A rollback, a `seed --redo` or a teardown an operator agrees to reaches the vault, and a staging rollback took the key. It is the one secret whose loss outlives the system: every link already in an inbox stops verifying.
  
  - **The key lives outside every D1.** `backend: "cf-secrets-store"`, `scope: "environment"`: one entry, `<project>-<env>-email-link-signing-key`, none shared. `pithy secrets provision` creates it when absent and binds it in the app Worker; `pithy email provision` binds the same entry in the email host. The host signs, the app verifies.
  - **A token names its audience.** Callback tokens are `v: 2` and carry `aud`, the origin their links point at. The routes refuse a token presented anywhere else, so a key misconfigured as shared still cannot let a staging link act on production — the unsubscribe route included, which writes into the suppression list both environments bind.
  - **Rotation keeps its versions.** The entry holds the `{ currentVersion, versions }` envelope, so a link minted under a retained previous version still verifies.
  - **`pithy doctor` reports the move.** A missing Secrets Store entry, and a key still held in an environment's D1 vault, are each a `Settings:` finding for that environment.
  - **`pithy secrets rm --backend d1`** removes the row a moved declaration left behind, one named environment at a time. A plain `rm` routes by the declaration and would delete the live entry.
  
  **Moving the key invalidates links already sent.** The D1 value is sealed under a master key no command can read, so it cannot be carried into the new entry as a previous version, and links minted before this release name no audience. They answer `email/invalid_token`. The path is in `docs/commands/secrets.md#moving-a-secret-off-d1`.

- [#600](https://github.com/pithy-sh/pithy/pull/600) [`32186ff`](https://github.com/pithy-sh/pithy/commit/32186ff9efe385665496f1ecafe315f4e248ae3a) Thanks [@kingmesal](https://github.com/kingmesal)! - Every `pithy` command refuses a flag it does not declare. `pithy doctor --bogus-flag yes` exited 0 with the output of `pithy doctor`, and a typo in a safety flag ran the unsafe version. It now exits 1 with `Unknown flag: --bogus-flag.` and the flags the command does take; under `--json` the refusal is one `{ "error": … }` line, `validation/invalid_input`, with an `unrecognized_keys` issue per flag. It is refused wherever it is typed, so `pithy secrets rotate API_KEY --dry-rn` is refused rather than run for real. A group refuses one too, so `pithy token --json` is no longer answered with usage. The check runs before `--version` and the hidden root flags, so neither prints over a typo.
  
  Remedies that cited an undeclared `--env` no longer do: the email settings check and host-env report name `pithy email provision` and `pithy secrets provision`, and `pithy deploy --kit` names `pithy <capability> provision`. Each spans every environment and takes no `--env`.
- Updated dependencies [[`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`db6674a`](https://github.com/pithy-sh/pithy/commit/db6674a775fc14c4e20410352bdd90c1c54abed8), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`d7a7168`](https://github.com/pithy-sh/pithy/commit/d7a7168e2ce7d2769d220e39d55e095a4477a31f), [`32186ff`](https://github.com/pithy-sh/pithy/commit/32186ff9efe385665496f1ecafe315f4e248ae3a)]:
  - @pithy-sh/core@0.7.0
  - @pithy-sh/secrets@0.2.4

## 0.3.3

### Patch Changes

- [#576](https://github.com/pithy-sh/pithy/pull/576) [`7d9a7c4`](https://github.com/pithy-sh/pithy/commit/7d9a7c48e26dffd9d1062af0b743049b967e78e1) Thanks [@kingmesal](https://github.com/kingmesal)! - A release now publishes what it built.
  
  `release:local` never ran a build. It versioned the packages and published whatever `dist/` was lying in the checkout, so the 2026-09-14 release put twenty-two packages of weeks-old compiled code on npm under fresh version numbers — and `@pithy-sh/organization`, never built in that checkout at all, with no `dist/` and every deep import resolving to nothing.
  
  This is those twenty-two, republished from a build. Nothing in the source changed; the artifact did.
  
  The release builds now, after the bump and before the publish, and packs every tarball through the gate CI already ran. `packFaults` gains the one question a tarball can answer about how old its build is: the version compiled into `dist/version.generated.js` must be the version being published.
- Updated dependencies [[`7d9a7c4`](https://github.com/pithy-sh/pithy/commit/7d9a7c48e26dffd9d1062af0b743049b967e78e1)]:
  - @pithy-sh/core@0.6.1
  - @pithy-sh/secrets@0.2.3

## 0.3.2

### Patch Changes

- Updated dependencies [[`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2), [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2), [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2), [`afc4235`](https://github.com/pithy-sh/pithy/commit/afc4235968d9d6b31470a356da1a95936a6fe98c), [`814bc25`](https://github.com/pithy-sh/pithy/commit/814bc25fb852dc6397c1824ca8cbd82f52f52be2)]:
  - @pithy-sh/core@0.6.0
  - @pithy-sh/secrets@0.2.2

## 0.3.1

### Patch Changes

- Updated dependencies [[`0657549`](https://github.com/pithy-sh/pithy/commit/0657549d250a2f97c591d7ab1336f0e019d72831)]:
  - @pithy-sh/core@0.5.0
  - @pithy-sh/secrets@0.2.1

## 0.3.0

### Minor Changes

- [#556](https://github.com/pithy-sh/pithy/pull/556) [`65d9ba0`](https://github.com/pithy-sh/pithy/commit/65d9ba01ebb3790f744306b3a7e6042212d6c369) Thanks [@kingmesal](https://github.com/kingmesal)! - A failed send now records why it failed.
  
  The job's `error` column held the bare code, so a magic link that failed five times read `E_UNKNOWN` five times — while the sentence naming the cause was built one line away and thrown out with the error. It carries the provider's own words now, and a numeric provider code is recorded as itself instead of being flattened.
  
  An authentication failure is also terminal. `E_UNKNOWN` is retryable because it means nothing named itself, and a token that cannot send as your domain is not a momentary fault — it was spending the whole attempt budget in silence.
  
  `ClassifiedSendError` gains `detail`, the line both the row and the log read.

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

- [#544](https://github.com/pithy-sh/pithy/pull/544) [`3e55d2f`](https://github.com/pithy-sh/pithy/commit/3e55d2f467527c5f329b47e81c3d150c701feef9) Thanks [@kingmesal](https://github.com/kingmesal)! - The email scheduler asks whether anything is due before it starts a Workflow.
  
  The host's cron fires every minute and started a scheduler Workflow unconditionally — the only gate was `SCHEDULER_ENABLED`, and nothing looked at the queue. "Is anything due" was asked *inside* the Workflow, so an idle minute cost an instance creation and a billed step before it could discover there was nothing to do: wake, create instance, persist step, query D1, find nothing, exit. 1,440 times a day, per environment.
  
  On Workers Free that is the whole problem. The allowance is 3,000 steps a day, account-wide, and a default project provisions staging and prod — so the email host alone consumed 96% of it while sending no mail, and anything that actually sent competed for the remaining 4%.
  
  `scheduled()` now runs the due query first and creates the Workflow only when a row comes back. **The probe and the tick share one predicate** rather than restating it — a second copy is a second thing to drift, and drifting closed would silently skip mail that was due. The batch-size check runs before the probe, so a misconfigured worker still says so on its first tick rather than its first busy one.
  
  Nothing about delivery changes. The scheduler was never on the critical path for an immediate send, which resolves its sender and starts its Workflow inline; it serves scheduled and timezone jobs whose `sendAt` has arrived, plus the safety net for rows past their grace and sends past `stuckMs` — all already on a one-minute tolerance.
- Updated dependencies [[`caab3fa`](https://github.com/pithy-sh/pithy/commit/caab3fab1c08b7f4b8f515c03d7d58e08e4f7bae), [`3e55d2f`](https://github.com/pithy-sh/pithy/commit/3e55d2f467527c5f329b47e81c3d150c701feef9)]:
  - @pithy-sh/core@0.4.0
  - @pithy-sh/secrets@0.2.0

## 0.1.7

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

## 0.1.6

### Patch Changes

- [#511](https://github.com/pithy-sh/pithy/pull/511) [`103e55a`](https://github.com/pithy-sh/pithy/commit/103e55acc4fa653b43bcaa0d518f7ceaf5628173) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy doctor` no longer tells a correctly-configured project to hardcode an origin.
  
  The recommended shape is `email({ baseUrl: PUBLIC_ORIGIN })` over `originFor(compositionEnvironment(), DOMAINS)`, and `doctor` loads a config **once, under `dev`** — an environment `domains` declares by design, so the derived value is `http://localhost`. Compared against the origins staging and prod declare it matched neither, and the report told the project to set `baseUrl` to one of them **by name**.
  
  That is the single-origin mistake `docs/CLI.md` exists to prevent, offered to the projects that got it right: write one environment's origin into that key and a staging deploy mails real users links into production, an unsubscribe from a staging test unsubscribes that person in production. Easy to follow, named two specific origins, and wrong.
  
  A loopback origin is now passed over. A hardcoded one is indistinguishable from a derived one at that point — same string, same key, no environment in hand — so the question stays where it can be answered: `pithy deploy --env` refuses an environment whose origin its config does not declare, and `Origins:` reports the placeholder before a deploy is attempted.

## 0.1.5

### Patch Changes

- Updated dependencies [[`ac4db92`](https://github.com/pithy-sh/pithy/commit/ac4db92f6549c57c88b68d68eccaa552480ec437)]:
  - @pithy-sh/core@0.2.0
  - @pithy-sh/secrets@0.1.5

## 0.1.4

### Patch Changes

- [`1b3a116`](https://github.com/pithy-sh/pithy/commit/1b3a116e2f21d9c80fa1e494270205f7f8224c2c) Thanks [@kingmesal](https://github.com/kingmesal)! - Every distributed file carries its SPDX notice.
  
  The source stamper has always run on `src`. Nothing stamped what is built from it — tsdown drops a file's leading comment on emit, and `tsc --emitDeclarationOnly` drops one that is not attached to a declaration — so the `.js` and `.d.ts` an adopter actually opens carried no notice while every source file did. The tarballs have always shipped `LICENSE` and declared a license, so nothing was ever unlicensed; what was missing is the notice on the artifact.
  
  Both halves are stamped now, from **the package's own declared license**, through the same `buildHeader` that writes source. `@pithy-sh/audit` is `FSL-1.1-MIT`, so this is not a formality: a notice fixed at MIT would have put the wrong terms on its compiled output while its source read correctly.
  
  `bun run verify-published` refuses a tarball shipping a `dist` file without one.
  
  No code changed in this release for most of these packages — the bytes differ only by the two comment lines at the top of each built file.
- Updated dependencies [[`82bb9a0`](https://github.com/pithy-sh/pithy/commit/82bb9a0ce3a70ac0f66cc86d8b7bae64f9a3109e), [`509d921`](https://github.com/pithy-sh/pithy/commit/509d921580b6630d27a7534f29206e8e8a4d3678), [`1b3a116`](https://github.com/pithy-sh/pithy/commit/1b3a116e2f21d9c80fa1e494270205f7f8224c2c)]:
  - @pithy-sh/core@0.1.5
  - @pithy-sh/secrets@0.1.4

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
  - @pithy-sh/secrets@0.1.3

## 0.1.2

### Patch Changes

- [`b8673f3`](https://github.com/pithy-sh/pithy/commit/b8673f3a08377ecaff9f43aad600d6aae0660ef4) Thanks [@kingmesal](https://github.com/kingmesal)! - Every package installs from npm. Twenty of them did not.
  
  `0.1.0` and `0.1.1` published their dependencies on sibling packages as `workspace:*`. That is a Bun, pnpm and yarn convention, and **npm does not implement it** — measured both ways, `npm pack` leaves it verbatim from the package directory and from the repository root with `-w`. Changesets publishes through `npm publish`, so the range reached the registry unrewritten and no resolver could do anything with it. `bun add @pithy-sh/cli` failed before installing anything. Only `core` and `ui-react` worked, because they depend on no sibling.
  
  Internal dependencies now carry a concrete range, which Changesets already maintains across releases, and which still resolves to the workspace locally — a package's siblings link exactly as before.
  
  **Nothing in this repository could have caught it.** Every test here runs inside the workspace, where `workspace:*` resolves perfectly; the range is only wrong once it leaves. So the check moved to where the evidence is: `verify-published` now extracts the manifest from a real tarball rather than reading the one on disk, and fails on a workspace range in anything a consumer installs. A devDependency keeps it, because a consumer never installs one.
- Updated dependencies [[`b8673f3`](https://github.com/pithy-sh/pithy/commit/b8673f3a08377ecaff9f43aad600d6aae0660ef4)]:
  - @pithy-sh/core@0.1.2
  - @pithy-sh/secrets@0.1.2

## 0.1.1

### Patch Changes

- [`dfda7b2`](https://github.com/pithy-sh/pithy/commit/dfda7b25c897f3fe30ad7d498dde1216a25edc09) Thanks [@kingmesal](https://github.com/kingmesal)! - Released from CI, with provenance.
  
  Every package's first release was cut from a laptop, and a laptop has no OIDC identity to attest with — so `0.1.0` carries no provenance. This one is built and published by the release workflow over npm trusted publishing, so `npm audit signatures` can verify each tarball came from this repository, from `main`, from the workflow that claims it.
  
  No code changed. The difference is what an adopter can prove about what they installed.
- Updated dependencies [[`dfda7b2`](https://github.com/pithy-sh/pithy/commit/dfda7b25c897f3fe30ad7d498dde1216a25edc09)]:
  - @pithy-sh/core@0.1.1
  - @pithy-sh/secrets@0.1.1

## 0.1.0

### Minor Changes

- [#254](https://github.com/pithy-sh/pithy/pull/254) [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729) Thanks [@kingmesal](https://github.com/kingmesal)! - A project declares which environments it has, and three parts of the CLI stop guessing.
  
  Nothing said. The set existed only as `env.<name>` stanzas in each Worker's `wrangler.jsonc` — per Worker, so two Workers in one project could disagree with nothing reconciling them — while `ManagedEnvironment` held a closed enum of `staging` and `prod` and `seed.productionEnvironments` invited a project to name a third. An adopter adding `env.live` got `pithy migrate --env live` working, `<project>-live-db` created, and `pithy secrets provision` skipping it: no master key, no manager, no store entry, silently, until the first request.
  
  The root `pithy.config.ts` now carries `environments`, defaulting to `["staging", "prod"]`. `pithy init` asks with that default — one keypress for the common case, and no line written into the config, because a declaration that repeats the default says nothing. A non-interactive `init` takes the default and is byte-for-byte what it always was. The list is ordered, least-production first: that is the order provisioning walks, and the last entry is the one a `global` account-level secret is written through, which used to be the literal `prod` even for a project that had none. `dev` cannot be declared — it is local, it is the top-level wrangler stanza, and it always exists. `global` stays reserved.
  
  **Declared and managed are one set, deliberately.** `ManagedEnvironment` is no longer a closed enum; it is the declaration. The cost is named rather than hidden: everything that iterates the set multiplies with it, and the largest item is a manager Worker per environment with its own rotation cron, so a project declaring five environments gets five managers. The alternative — a second, smaller "but only these are managed" list — is the bug restated, because an environment that deploys and is not managed is one whose secrets have no master key, which is exactly the silence `live` was already in. So declaring an environment is what costs a manager, and that is the one decision, in the one place `pithy doctor` can see it.
  
  `--env` refuses an environment the project does not declare, by name, listing the ones it does. `pithy init` and `pithy worker add` generate each Worker's `env.<name>` stanzas from the declaration rather than a hardcoded pair, with their binding arrays empty — a stanza that asserts nothing is the honest shape, and an existing project's scaffolded stanzas keep working untouched.
  
  **A fresh `init` still writes those stanzas**, and that is a decision with a reason in the source. `pithy add <capability>` writes bindings into the stanzas that exist and creates none, so a project scaffolded without them would have its very next `pithy add auth` bind `dev` alone and leave staging and prod silently unbound — a worse silence than the one this closes. Provisioning owning the stanza is right and is the follow-on work.
  
  `pithy doctor` gains an `Environments:` block and an `environments` key in `--json`. It reports a Worker whose stanzas disagree with the declaration, and — separately, because the remedies are opposite — a declaration changed **after** provisioning: an undeclared stanza still carrying resource ids. That one is never applied. `<project>-<env>-<thing>` is recomputed and never stored, so changing an environment name does not rename a database; it orphans it, exactly as renaming `name` does. The report names the ids and stops. A stanza whose bindings carry no ids is read as not provisioned rather than as broken.

- [#286](https://github.com/pithy-sh/pithy/pull/286) [`d597eb3`](https://github.com/pithy-sh/pithy/commit/d597eb3c6f07c8bb47f5c00c19f7402f8327a46d) Thanks [@kingmesal](https://github.com/kingmesal)! - Semver and address normalization are primitives now, and the kit uses them.
  
  The kit exported neither, so the first adopter wrote both. Taken up before publication, when it costs one commit rather than a deprecation.
  
  `@pithy-sh/core/src/semver/semver` is semver §11.4, once: `parseSemver`, `formatSemver`, `compareSemver`, `semverGap`. The four rules that decide a release feed's order are each one line to get wrong quietly — numeric identifiers compare numerically and alphanumerics lexically, a numeric identifier ranks *below* an alphanumeric one, a longer identifier set wins when every shared one is equal, and a stable outranks every prerelease of the same core. Numeric identifiers are compared as digit strings, not through `Number`, because above 2^53 two distinct identifiers round to the same float and `latest` becomes whatever order the rows arrived in.
  
  The CLI's update notifier uses it and stays narrow: `parseVersion` still drops the prerelease, so nobody on the stable channel is nagged about an `rc.1`. Its tests pass unmodified. It now refuses a handful of strings it used to coerce — `1.2.` was `1.2.0` and `01.2.3` was `1.2.3` — none of which a registry ever returns.
  
  `@pithy-sh/core/src/address/address` is the one rule for whether two strings are the same person. It trims and lowercases both halves, and it deliberately does **not** collapse subaddressing or dots, unicode-normalize, convert IDN, or validate — the boundary is written down in `docs/CONVENTIONS.md`, because a normalizer that quietly merges two people is worse than none. `parseAddress` sits beside it for mail headers: unwrap `Ada Lovelace <ada@example.com>`, bound it, refuse anything that is not one address, return it normalized.
  
  Five capabilities compared addresses with five copies of `trim().toLowerCase()`, and a disagreement between them presents as "the suppression list did not work" rather than as anything about addresses. `auth`, `email`, `support`, `testers` and `matchmaking` now route through the primitive. `support`'s `normalizeAddress` and `email`'s `normalizeEmail` are gone; use core's `parseAddress` and `normalizeAddress`.

- [#285](https://github.com/pithy-sh/pithy/pull/285) [`984073c`](https://github.com/pithy-sh/pithy/commit/984073c9ac9d6dc9b6867d45d43eee2969b2bf76) Thanks [@kingmesal](https://github.com/kingmesal)! - An unsubscribe no longer disables passwordless sign-in.
  
  The suppression list is keyed by address and holds no memory of which message somebody was refusing, and the send path blocked on any row whatever its reason. So one opt-out from a weekly digest — entirely legitimate — also withheld that person's magic link. Passwordless is the kit's sign-in and there is no password to fall back on, so the account became permanently unreachable, and nothing said so: the send was *skipped*, not failed, so the caller saw success and the person saw an empty inbox.
  
  Two doors, and closing one was never enough. **A template now declares its kind** — `transactional` or `elective` — and the kind decides everything downstream. It is not an argument a caller passes, because a caller can get it wrong and the failure is an account nobody can reach; templates are this capability's own, so `magicLink` and `otp` are transactional by declaration and no call site can send them any other way. There is no default: a forgotten kind is a type error.
  
  Transactional mail carries no unsubscribe affordance and no `List-Unsubscribe` header. That header is not extra safety on a login message — it publishes a mechanism for disabling authentication, one tap from the mail the account depends on, and some clients surface it as prominently as the body. Elective mail carries both, with RFC 8058 one-click; the unsubscribe callback answers a POST so the header is honest rather than decorative.
  
  And the suppression check now consults the reason. A hard bounce or a complaint blocks everything — the mailbox is dead, or the domain's reputation is at stake, and neither is softened by the message being one somebody is waiting for. An operator's `manual` block still stops everything, because narrowing it would overrule the person who set it. An unsubscribe blocks elective mail only. `SendOutcome` gained `suppressionReason`, and the job row and event carry it, so a skipped send is reported rather than swallowed.
  
  `isSuppressed` is replaced by `blockingSuppression(db, email, now, kind)`, which returns the reason that blocked or `null`. The kind is required rather than defaulted: the default that reads as safe is the one that locks people out.

- [#298](https://github.com/pithy-sh/pithy/pull/298) [`7c5b11b`](https://github.com/pithy-sh/pithy/commit/7c5b11ba3c0028d6f33ab826aaae4dfb25fa52b8) Thanks [@kingmesal](https://github.com/kingmesal)! - A delivered job stops holding the link it mailed.
  
  `enqueueEmail` wrote the caller's payload into `pithy_email_jobs` verbatim and nothing in the capability ever deleted a job row, so every link ever mailed stayed in plaintext for the life of the table. For a newsletter that is a send log. For a magic link the payload *is* the sign-in link, for an OTP it is the code, and for an invitation it is the token — a second, permanent copy of a live credential in a table nobody thinks of as holding secrets. An adopter storing invitation tokens as digests then mailed the plaintext into this table, and the digest bought nothing.
  
  A delivered job's payload is now emptied and stamped with `payloadRedactedAt`, in the same write that marks it `sent`.
  
  **"Spent" means after the last attempt this job will ever make, not after the first.** `sent` is the only status that qualifies — and it qualifies because a retry is already refused for it, a delivered job being a duplicate email to a real person. Every other outcome keeps its inputs on purpose: a `failed` job is what `POST /email/jobs/:id/retry` exists for and it re-renders from the payload, and a `suppressed` job never sent anything and its block can be lifted. A payload dropped too early is a message that cannot be resent, which is a worse failure than the one being fixed.
  
  **It is the default for transactional templates, keyed on the category rather than the kind.** The kind answers "may this be refused"; this question is "are these inputs a one-time credential". `testerNudge` proves they are different axes: it is elective, and its CTA is an opt-in URL that authenticates a tester — keying on the kind would have left exactly that one live. `newsletter` and `marketingCampaign` keep their payloads, which are copy authored for a batch rather than anyone's credential.
  
  What an operator needs is untouched: was this sent (`status`, `sentAt`, the `sent` event), to whom (`toAddress`), what it was (`template`, the rendered `subject`), and whether it arrived (`messageId` and the bounce/open/click events). Nothing changes at the management routes, where the payload was never projected.
  
  `pithy_email_jobs` gains a nullable `payloadRedactedAt` column.

- [#298](https://github.com/pithy-sh/pithy/pull/298) [`7c5b11b`](https://github.com/pithy-sh/pithy/commit/7c5b11ba3c0028d6f33ab826aaae4dfb25fa52b8) Thanks [@kingmesal](https://github.com/kingmesal)! - An operational notice can be sent, and the closed registry is a decision on the record.
  
  An app composing `email` could send a magic link, an OTP and a warning about a sign-in. It could not send *"a capability you run has a security release"* or *"a secret has not been rotated in ninety days"*. The nearest template was `securityAlert`, which is about a session and closes with "if this was you, no action is needed" — the opposite meaning.
  
  `operationalNotice` is that shape: what happened, what it happened to, when, how serious, and one place to act on it. Facts are label/value rows, so a rotation, a release, an unreachable connection and a stuck job all fit one template — they differ in their words, and the words are payload.
  
  **Severity is expressed, not flattened.** Each level owns a word — `Notice:`, `Action needed:`, `Critical:` — and that word leads the subject line, so the urgency is readable in an inbox list before anything is opened. It is repeated in the body and in the text part, and only then reinforced by color. A design whose only difference between "a release is out" and "sign-in is broken" is a hex value teaches people to ignore both. There is no default severity: a caller who forgot the field would otherwise send an outage at the volume of a release note.
  
  It renders with no link-signing key, because it is transactional and mints no token. An operational notice that cannot render is the notice you needed most.
  
  **The registry stays closed, and the reasoning is now written down** in the package README. The Workers runtime forbids code generation, so a template cannot be compiled where it runs; an open registry could only accept a precompiled Handlebars spec built in the adopter's own build, and Handlebars refuses a spec whose compiler revision differs from the runtime's. Opening it would also make the message kind a claim a call site can assert again, and make escaping conventional rather than structural. What the closure obliges instead: a missing shape is a bug in the kit, and where the words are the adopter's, the template takes them as payload — `supportReply`, `testerNudge` and now `operationalNotice` are all that pattern.

- [`31542bd`](https://github.com/pithy-sh/pithy/commit/31542bd5318ab126de7fe9c1eeae0221ecaa7d6a) Thanks [@kingmesal](https://github.com/kingmesal)! - Suppression is automatic. Compose `email(...)` and a hard-bounced address is never queued for a send — no binding name in your config, no option threaded through your routes, no constant of your own.
  
  `enqueue` already spared consumers `DB` and `EMAIL_SENDER`; it did not spare them the suppression list. So a consumer that wanted to know whether a message would actually reach somebody had to name `EMAIL_SUPPRESSIONS` itself, build the database, and call `blockingSuppression` — the one binding the capability offered no accessor for was the one binding a consumer could not avoid naming. `pithy-sh/dashboard` carried a `suppressionsBinding` option and a defaulted constant for exactly that, and can now delete both.
  
  `EmailEnqueueEnv` carries `EMAIL_SUPPRESSIONS`, which the capability has always declared as a required binding, and `enqueue` reads it off the env you already forward. A blocked recipient's job row is born `suppressed` with a `suppressed` event beside it, and `EnqueueResult` carries `suppressionReason` — so a caller learns at the moment it asked, rather than discovering three ordinary skips in a send log next week. `runSend` remains the authority, because whether an address is blocked is a question about the instant of sending and a scheduled job is enqueued days before that; this is the caller being told, not a second gate.
  
  **It is asked of the template's own kind, never a restated `"transactional"`.** That is what keeps an unsubscribe from a newsletter from withholding an invitation while a hard bounce withholds both, and an automatic check that treated every send alike would have started dropping those silently. `send/aSuppressionNeedsNoDeclaration.workers.test.ts` drives all eight reason-by-kind cells end to end against a frozen table — written out rather than derived from the function it polices — and asserts the table names every reason and kind the schemas declare, so a new one fails the build rather than passing untested.
  
  **And the list is yours.** `EmailCapability.suppressions(env)` hands back the Kysely handle, still naming no binding, and `blockingSuppression`, `suppress`, `unsuppress`, `listSuppressions` and `suppressionBlocks` are exported from the package root. An operator lifting a block on an address a customer has fixed, or a support screen explaining why a letter did not go, is ordinary code against an ordinary table. Nothing gates it — the only thing the capability keeps for itself is the wiring.

- [`fc7f19f`](https://github.com/pithy-sh/pithy/commit/fc7f19f6a4248eef00c98d6e907a14846a99a169) Thanks [@kingmesal](https://github.com/kingmesal)! - A Workflow can send mail. `enqueueFromEnv(this.env, input)` reaches the composed email capability from inside a durable step, with the from-identity and theme `pithy.config.ts` resolved and nothing restated.
  
  A `compose` hook hands every composed capability to every other one, so a route can hold `@pithy-sh/email`'s bound `enqueue` and call it — `@pithy-sh/auth` does exactly that for magic links. A Workflow class cannot: the runtime constructs it with the worker `env` and nothing else, and a composed seam is a closure rather than a binding. The two ways past it were both the adopter's to take and both wrong — rebuild the seam from `env` plus a restated sending identity, free to drift from the config that owns it, or pass the closure through Workflow params, which are serialized.
  
  So a durable job could not send mail, and `pithy-sh/dashboard`'s key-rotation notice was written, tested, and reachable by nothing: a monthly unattended pass over credentials into other people's production systems, whose most valuable notification was the one that could not be delivered.
  
  `createBackend` now records the composed set after every `compose` hook has run, and `@pithy-sh/core/src/capability/composition` publishes `composedCapabilities()` and `composedCapability(name, guard)` to read it. It is reasoned rather than convenient: `createBackend` runs at module load and Cloudflare requires a Workflow class to be exported from the same worker entrypoint as the `fetch` handler, so the composition has already happened in that isolate before any step body runs — the same footing `@pithy-sh/secrets`' shared accessor stands on. A second assembly replaces the first rather than merging, and an un-composed isolate raises a wiring fault naming what to compose rather than answering emptily.
  
  This is not a service locator for application code. A route has `c.var` and a capability has its `compose` hook; both are better and both stay the way to reach a seam. It is for the one caller that has neither.

- [`c008dc4`](https://github.com/pithy-sh/pithy/commit/c008dc473f016802c8baec33952564a4f83be95c) Thanks [@kingmesal](https://github.com/kingmesal)! - A single bad recipient no longer blocks the rest of a send batch — which is what this file has always said it did.
  
  `runSendBatch`'s docblock has promised since the file was written that *each job is independently retried and backed off by the Workflow runtime, so a single bad recipient never blocks the rest of the batch*. The loop did not do it. A step whose retries were spent threw, the throw came out of the loop, and every job behind it went unsent — on that attempt and on **every replay of the body**, because a Workflow re-executes from the top and serves the journal, arriving at the same failing step again. A batch of fifty lost forty-seven messages to one recipient whose template would not render or whose row was deleted mid-flight.
  
  Each job is contained now, on `testers`' `runDurableDailyPass` shape. `runSendBatch` returns a `BatchSendReport`: one entry per job, `attempted` carrying the send's outcome, `unfinished` carrying the job id alone. The two share no field, so a job the batch could not finish cannot be read as one `runSend` concluded on. `EmailSendWorkflow.run` returns it, so the record is the instance's own output, beside the failed step in its journal.
  
  **The step runner is not one of the contributors.** A send that ran and failed is contained; a runner that will not start the step at all is the durable mechanism refusing — an instance being torn down — and that is rethrown. A body that keeps calling a runner which has refused is a body that has not noticed it is being killed.
  
  **Nothing from the throw travels.** What a send throws carries a recipient's address, a provider's response, and sometimes the rendered link itself, and none of it belongs in a value the instance publishes. The row is left where the scheduler's `stuckMs` re-drive finds it.

- [`0e72c11`](https://github.com/pithy-sh/pithy/commit/0e72c114da84c2c327db2174eb3a091571db654e) Thanks [@kingmesal](https://github.com/kingmesal)! - A job row can say what its message was *about*, so one template can carry more than one message.
  
  `pithy_email_jobs` gains `correlation`: a nullable text column, set at enqueue through `EnqueueInput.correlation`, matched by `sentSince`, indexed as `(correlation, created_at)`. Opaque — this capability never parses it, renders it, or puts it on a header or a link.
  
  `[#354](https://github.com/pithy-sh/pithy/issues/354)` shipped `sentSince(db, { to, template, since })` and could not finish its only intended consumer. Six account notices — a plan ending, ended, standing after all, refunded, revoked, paused — ride one `operationalNotice` template to the same addresses. `(to, template)` sees one undifferentiated pile.
  
  **The cost of that was not a duplicate.** The caller uses the answer *positively*: the correction letter, *your plan is not ending after all*, goes out only when the letter it corrects already did. So an under-report sends nothing at all. It withholds the correction from somebody holding a letter that has stopped being true, and nothing raises. Silence, to the one person owed the message.
  
  `SentFilter` is now a union: `(to, template)`, or a `correlation`, or both. A union rather than three optional fields because of the shape it forbids — a filter naming neither axis is an unbounded scan of every email a project ever queued, asked on the path that decides whether to send. It cannot be constructed.
  
  **Not `campaignId`.** That column is documented marketing-only, and repurposing it would not merely be a misleading name: it is copied onto every `pithy_email_events` row, grouped by `campaignStats`, and signed into the tracking token that travels in the URLs of delivered mail. A transactional discriminator put there lands in campaign analytics and inside a string a recipient's mail client fetches.
  
  The column is folded into `email_0001_init` rather than added as a `0002`, per CONTRIBUTING.md §Migrations and the gate that enforces it. The condition was checked, not assumed: `@pithy-sh/email` is `0.0.0` and 404s on npm, and the only adopter's pinned Cloudflare account holds no D1 database at all. Nothing anywhere has a row to walk.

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

- [`3d532e5`](https://github.com/pithy-sh/pithy/commit/3d532e57051b854b15444e39d4089e7e0b7184e1) Thanks [@kingmesal](https://github.com/kingmesal)! - `enqueueEmail` answers with the subject it wrote.
  
  The sentence is already in hand when the row is built — rendered in the recipient's language, two lines above the insert. Returning it means a caller keeping an audit trail records the string the job row was written with, instead of re-rendering the same catalog key and hoping the two agree. They agreed by coincidence for as long as everything was English; pass a locale and they part.
  
  It is the **enqueue-time** render, and that boundary is stated rather than implied. `runSend` renders again in the send Worker at the moment the message leaves, and rewrites `pithy_email_jobs.subject` from that render — because a template corrected, a theme renamed, or a catalog sentence retranslated in between would otherwise leave the send log describing a message nobody received. So record the returned value as what you *queued*. A trail that has to reflect what was *delivered* reads the row back after the send.
  
  Not the body. A body is large, it is the thing the kit is careful never to log, and no caller has a reason to hold one.

- [`8ee9a7f`](https://github.com/pithy-sh/pithy/commit/8ee9a7faa71f641bdcf362d4c05cd3cd7687c64e) Thanks [@kingmesal](https://github.com/kingmesal)! - The send log can be scanned for the language it sent in.
  
  `pithy_email_jobs.locale` is written on every row and was projected only on `EmailJobDetail` — so a pane listing a hundred jobs could answer "what language did this go out in?" only one row at a time, through the route that carries the whole address and is audited as a disclosure. A hundred audited disclosures to render a column, or no column.
  
  `EmailJobListItem` carries `locale` now, projected from the row it was already stored on. It fits the schema's own rule — enough to scan, not enough to harvest. A BCP-47 tag is structural exactly as `template`, `category` and `mode` are: it names the kind of mail without carrying a character of its content or a character of the recipient.
  
  Null means the recipient never chose one and it went out in the kit's English, which is what somebody diagnosing "why is half this account getting English" is scanning for.
  
  Not `subject`. That is content, it routinely names the recipient's own things, and it stays where the address is.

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

- [#48](https://github.com/pithy-sh/pithy/pull/48) [`e5b8a60`](https://github.com/pithy-sh/pithy/commit/e5b8a6072612d8e0a331833c0bc6e2b7c86b9ce4) Thanks [@kingmesal](https://github.com/kingmesal)! - New package: `@pithy-sh/email` — D1-backed email jobs with immediate, scheduled, and per-timezone sends, themeable Handlebars templates, and built-in open/click/bounce/unsubscribe tracking.

- [#60](https://github.com/pithy-sh/pithy/pull/60) [`3133990`](https://github.com/pithy-sh/pithy/commit/3133990da6dda8af5f2d0dffc34fa919ff3564c5) Thanks [@kingmesal](https://github.com/kingmesal)! - Expose a bound `enqueue` seam on the email capability. A consumer (e.g. `@pithy-sh/auth`) delivers mail by passing its worker env and the high-level input; the capability owns the `DB`/`EMAIL_SENDER` bindings, the from-identity, and the theme — no capability assembles the email infrastructure itself.

- [#83](https://github.com/pithy-sh/pithy/pull/83) [`b84ec9e`](https://github.com/pithy-sh/pithy/commit/b84ec9ec2b785d4756067f6fdc8c4780bf978e1e) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy ui add react` scaffolds a React 19 front end into a Worker and wires it end to end — HMR against real bindings in dev, one origin in production, and passwordless sign-in already working when auth is composed. Every route Pithy provides now declares its params, query, and body on the route itself, validated by one mechanism.
  
  Two edges change what a caller sees. Free-form params — `userId`, invite `id`, room `code`, media and session ids, email tokens — are now shape-checked and can answer 400 where they previously reached a store. And a validator on the route line runs before the handler, so a request that is both malformed and unresolvable now returns 400 where it used to return the domain's 404.
  
  One more is a behavior change worth knowing about: a **repeated** query parameter is now a 400 on any validated query. `?window=a&window=b` previously resolved to one value silently; `@hono/zod-validator`'s `query` target hands the schema an array, which a scalar field rejects.
  
  Two more become correct rather than merely different. A body Hono cannot parse at all is now a 400 instead of a 500. And `turnstile()` reads the response token off a clone of the request, so a request that passes the humanity check still reaches the handler behind it — previously the gate consumed the body and only worked when it denied.

- [#100](https://github.com/pithy-sh/pithy/pull/100) [`0bb29e2`](https://github.com/pithy-sh/pithy/commit/0bb29e26617e3003ea1229415b623e0bb658f205) Thanks [@kingmesal](https://github.com/kingmesal)! - Every resource, secret, and token Pithy provisions is now named for your project, so two projects in one Cloudflare account can never quietly share — or destroy — each other's data.

- [#55](https://github.com/pithy-sh/pithy/pull/55) [`3c011eb`](https://github.com/pithy-sh/pithy/commit/3c011eba0febe0f9c2a179388e48905beae17e1e) Thanks [@kingmesal](https://github.com/kingmesal)! - Secrets are now resolved once per worker invocation and shared across all capabilities, cutting redundant Secrets Store round-trips.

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

- [`57c6df1`](https://github.com/pithy-sh/pithy/commit/57c6df11e5e553de8b034aba66db929dbd165c3e) Thanks [@kingmesal](https://github.com/kingmesal)! - A secret says where it comes from and how it is replaced.
  
  The registry has always known which secrets the kit cannot mint — no `devValue` — and nothing about how a human is supposed to get one. So `doctor` said *not set*, `secrets ls` said *not set*, and every client that wanted to say more carried its own table of names that went stale the moment a capability was added.
  
  Two axes, on the registry entry and mirrored into `pithy.manifest.json` as `secrets[]`, the route `devSecrets` already proved. **`origin`** is `minted`, `helped`, or `obtained`. **`rotation`** is `local`, `provider`, or `manual`. They are separate because neither follows from the other: a GitLab token is `obtained` and rotates by `provider`; an OAuth client secret is `obtained` and rotates only by a human. A Cloudflare account token is `helped` to create and `provider` to roll — one secret, two mechanisms, which is the case one axis cannot express.
  
  `SecretRecipe` is a union, not an enum, and `SECRETS_ENCRYPTION_KEYS` is why. It is minted — by `initialMasterKeyConfig` — and its value is an `EncryptionConfig`, so a recipe that knew only `random` would have failed to describe the first secret it was drafted around. `recipe: "encryptionConfig"` says both halves, and the entry still carries no `devValue`, because nothing arbitrary fills it.
  
  One axis, enforced. `defineSecretRegistry` refuses an origin without a rotation, a minted secret that does not rotate locally, a `devValue` without a random mint or a random mint without a `devValue`, and a structured mint on a text entry. `secrets()` now runs its merged registry through that check, so the master key is held to the rules every adopter's secret already was.
  
  A `documentation` link is `https:` and nothing else. `z.url()` accepts `javascript:alert(1)`, and this field is read out of `node_modules` and rendered as an anchor an operator clicks.
  
  An unrecognised issuer parses to `other` rather than failing, so a manifest written by a capability added tomorrow still renders in a client built today.
  
  Auth's four OAuth pairs now name the settings page a human goes to. Auth's session secret and email's link signing key declare the random mint they already performed. The secrets manager's Cloudflare token declares the permission groups `pithy token mint secrets` asks for, so nothing downstream repeats them.

- [`8eaea90`](https://github.com/pithy-sh/pithy/commit/8eaea90d1a35fd295733f8d33a04b4ce44119211) Thanks [@kingmesal](https://github.com/kingmesal)! - A resumed email batch dates its work by the pass, and its heartbeat still beats.
  
  `EmailSendWorkflow.run` read one clock in the driver body and gave it two jobs. A Workflow does not resume inside the step it died in — it re-executes the body from the top and serves every completed step from the journal — so a batch that backed off and resumed dated its remaining jobs, and the expiry of every tracked link in them, by the resume. A batch interrupted overnight promised half its recipients a link a day shorter than the other half.
  
  `SendDeps.now` is two fields now, because it was answering two questions with opposite lifetimes.
  
  `passStartedAt` is journalled in a `pass-instant` step and stable across a resume. It dates the work: `sentAt`, the redaction stamp, the events, and every link expiry. A link minted on the resumed half expires from the pass rather than from the mint — two people in one batch are promised the same window, and which attempt happened to render their message is not something they can see.
  
  `heartbeatAt` is a thunk, read fresh on every patch, and never journalled. **This is the half that had to be got right.** `updatedAt` is not a stamp: it is the scheduler's only evidence that a `sending` job is still being worked on, and `runScheduler` claims and re-drives anything older than `stuckMs` on the assumption its dispatch died. Journalling it makes a batch that resumes past that window report the job it is actively retrying as stranded — so the next tick starts a second send Workflow against it, and since `runSend` short-circuits only a job already `sent`, both attempts render and both call `send`. One person, two emails. A sweep journalled the single `now` and was reverted for exactly that; the test suite now drives it, with a real scheduler tick over a real resume, and a vacuity check that the detector still catches a batch that really did die.
  
  The Workflow's body moved to `workflows/sendBatch.ts` as `runSendBatch`, taking a structural step runner the way `reconcilePayments` and `runAtRestKeyRotation` take theirs. `worker.ts` imports `cloudflare:workers`, so nothing inside it could be exercised without deploying it — and every property worth proving here is a property of a resume.
  
  With this the driver-determinism gate's known-exceptions list is empty. It held three sites; [#327](https://github.com/pithy-sh/pithy/issues/327), [#328](https://github.com/pithy-sh/pithy/issues/328) and [#329](https://github.com/pithy-sh/pithy/issues/329) are all closed, and the gate now asserts against an empty set.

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

- [`e9abef5`](https://github.com/pithy-sh/pithy/commit/e9abef565cce1fba9aecfbb3d744915a80d90086) Thanks [@kingmesal](https://github.com/kingmesal)! - Stop the scheduler re-driving a batch's own queue while it is still working through it.
  
  [#327](https://github.com/pithy-sh/pithy/issues/327) made the *head* of a send batch honest: the job in a step is patched on the heartbeat clock, so a batch that backs off and resumes is not read as stranded. It said nothing about the jobs behind it.
  
  `runScheduler` claims a whole batch up front — every id stamped with the one instant of the claim — and dispatches a single send Workflow for it. That Workflow walks the list one job at a time, and nothing writes to a job it has not reached. So the tail keeps the claim instant, and a batch that takes longer to walk than `stuckMs` has its unreached jobs re-driven out from under it: a second send Workflow starts against a job the first is still coming for, `runSend` short-circuits only a job already `sent`, and both render and both call `send`. One person, two emails — [#327](https://github.com/pithy-sh/pithy/issues/327)'s outcome, from a direction its fix did not cover, and it needs no crash and no resume. It needs a queue longer than the timeout. At the shipped defaults — fifty jobs a batch, fifteen minutes — that is a batch averaging eighteen seconds a job.
  
  Liveness is a property of the **batch**, not of a row, so the batch says so. `renewClaim` stamps `updatedAt` on every still-`sending` job the batch holds, and each send step runs it over the jobs behind that one. In the step body, never as a step of its own: a step's result is journalled, its body is not, so the renewal runs on every attempt and never comes back from a journal — a resume renews the tail the moment it does real work again, and a backing-off retry renews it on each attempt. No job in a batch is then staler than the attempt currently running.
  
  The scheduler is unchanged. `updatedAt` still means what it has always been read as meaning; it is simply now written by the whole batch rather than by one step of it, so `stuckMs` measures the driver rather than the row. It was not widened, and it should not be: a timeout tuned to outrun a queue is a race with a slower horse, and every job an adopter adds lengthens the queue.
  
  A batch that genuinely dies mid-queue still has its tail recovered — the renewal renews a claim, it does not resurrect one, so a job that has left `sending` is left alone.

- [`832a853`](https://github.com/pithy-sh/pithy/commit/832a853ba486b174a39fb891d1de09b0f3a6a2c8) Thanks [@kingmesal](https://github.com/kingmesal)! - Make the send batch itself the claim, so its bookkeeping is linear and a batch in retry backoff is not re-driven.
  
  Two defects, one cause. [#340](https://github.com/pithy-sh/pithy/issues/340) answered "the scheduler re-drives a batch's own queue while it is still walking it" by having each send step renew the claim on every job behind it. It is correct about staleness and it did not count the writes: for a batch of N that is N(N-1)/2 row updates, **1,225 at the shipped `SCHEDULER_BATCH_SIZE` of 50**, on a setting with no ceiling. And it cannot cover the case beneath it — a step waiting out its retry backoff is running no body, so it renews nothing while being entirely alive, and past `stuckMs` a second send Workflow is dispatched for jobs the first will resume. Reproduced: claim three jobs, throw retryably on the first send, tick the scheduler twenty minutes later.
  
  Liveness is a property of the batch, and a batch is a Workflow instance. So the scheduler mints the batch's id before it claims, writes it to every row in the claim it was already making, and creates the send Workflow *under that id*. A tick that then finds those rows stale asks the runtime whether the instance is still running instead of reading a timestamp as a verdict — one question per batch, however many of its rows look stale. A `queued`, `running`, `waiting` or `paused` instance holds its jobs; anything else, and anything unrecognised, does not.
  
  Nothing is written on a job's behalf any more. A batch of fifty now writes what its fifty sends write and not one row more — 500 against 1,725, measured against D1's own `rows_written` and asserted, at two sizes, so the shape is gated and not just the number.
  
  The safety net is unchanged in the direction that matters. **The new answer may only ever veto a re-drive, never cause one:** a stale row naming no batch, or one whose instance cannot be reached, is re-driven exactly as before. A batch that genuinely dies mid-queue still has its unreached jobs recovered — that is the criterion this was checked against first, because a scheduler that recovers nothing satisfies every test about not double-sending.
  
  `stuckMs` was not widened, and should not be. A timeout tuned to outrun a queue is a race with a slower horse. It is now a filter over what is old enough to ask about, and the batch answers.
  
  `pithy_email_jobs` gains a `batch_id` column. `renewClaim` is gone.

- [`bf0994d`](https://github.com/pithy-sh/pithy/commit/bf0994d403aecd56e686d4f18d33361b02fe2dbc) Thanks [@kingmesal](https://github.com/kingmesal)! - Give every dispatcher of a send Workflow the batch id its rows carry, so a retry is not mistaken for the batch that failed it.
  
  `342-batch-cost` made the scheduler's re-drive a question about a Workflow instance rather than about a row's age: a job carries the id of the batch holding it, and a tick that finds the row stale asks the runtime whether that instance is still alive. The veto is only as good as the id it reads, and two of the three places that put a job into a state the scheduler queries were not maintaining it.
  
  **`retryJob` left the failed batch's id on the row.** That is the one instance guaranteed not to be coming for it, and — because a batch of fifty that failed job seven walks on to job fifty — usually one that is still running. So the id was wrong in both directions at once. While the old batch ran, the tick that should have re-driven the operator's retry asked about it, was told "alive", and held: the click sent nothing. When the old batch ended, the same row read as stranded and the tick started a second Workflow behind the one the retry had already started: the click sent twice. A retry now mints its own id, writes it in the same statement that makes the row queryable again, and creates the instance under it — or writes null, where there is no binding to dispatch on.
  
  **`enqueueEmail` minted no id at all.** Every immediate send was therefore born naming nobody, which the scheduler correctly reads as stranded, and it takes no crash to reach: the Email Service refuses once, `runSend` throws so the step backs off, and a backoff writes nothing — so within `stuckMs` the row is indistinguishable from a dead dispatch while its Workflow is alive and waiting. `runSend` short-circuits only a job already `sent`, so both instances render and both call the Email Service. This is the retry-backoff double-send the batch-id work was supposed to close, on the path it never reached. An immediate enqueue now stamps the row and creates the instance under that id; a `scheduled` or `timezone` job, and an enqueue with no binding, still name nobody, because nobody is coming.
  
  The claim is written **before** the `create` in both, which is what makes a lost dispatch answer safe: the instance can never be alive before the row can name it. A `create` that fails outright leaves a row naming an instance the runtime disowns, which reads as dead and is re-driven exactly as it was before batch ids existed — a failed dispatch still never loses an email.
  
  `send/batchIdentity.ts` states the invariant the three dispatchers keep and mints the ids they use. `batch_id` names *the instance coming for this row*, and never a record of which batch touched it last.
  
  The vacuity check was written first and is paired with every case: a batch that genuinely died must still have its jobs recovered. Both halves are driven against a Workflows fake with the platform's own behavior — including `get` rejecting for an id nothing was created under — through `runSendBatch` and a real scheduler tick, so a live batch is one that is actually backed off rather than one a stub says is alive.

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

- [`802513a`](https://github.com/pithy-sh/pithy/commit/802513a473828eee404b08d328a912b6b1faa8a4) Thanks [@kingmesal](https://github.com/kingmesal)! - The Workers Vitest integration is `@cloudflare/vitest-plugin`, and a scaffolded project says so.
  
  Cloudflare published version 1 of the Workers Vitest integration under a new name. `@cloudflare/vitest-pool-workers` is `@cloudflare/vitest-plugin`, and the configuration API is unchanged. The old name is not deprecated on npm — its `latest` is `0.22.0`, published two days before `@cloudflare/vitest-plugin@1.0.0` — but version 1 is where the integration continues, so that is what to follow. Every package here takes the new one at `^1.0.0`.
  
  **Your repository needs the same three edits**, and a `pithy init` scaffold has already had them. The dependency in `package.json`, the `cloudflareTest` import in `vitest.workers.config.ts`, and the `/// <reference types="@cloudflare/vitest-plugin/types" />` line in `cloudflare-test.d.ts`. Cloudflare ship a codemod that does all three — `bunx @cloudflare/codemods vitest:pool-workers-to-vitest-plugin`, with `--dry-run` to read it first. It rewrites prose as readily as code, so check what it touched.
  
  **Seventeen of these eighteen releases change nothing you can run, and that is the point.** Bytes do move in all eighteen tarballs — `bun pm pack --dry-run` shows every capability package shipping its `package.json`, its `src/cloudflare-test.d.ts`, and in sixteen cases its `vitest.workers.config.ts`, and this commit rewrites all three. None of them is runtime code: a devDependency name, a `/// <reference types>` line, and a test config. Nothing an import of `@pithy-sh/<capability>` reaches is touched. A patch version that says so is how the note above gets to the repositories that need it. `@pithy-sh/cli` is the one real change: it vendors `templates/starter`, so `pithy init` now scaffolds the new name.
  
  **The rename is not free, and the cost is one line of `docs/STACK.md`.** The old caret held the test harness on `miniflare` 4 for nothing — for a `0.x` package it resolved below the 0.20.0 that first pinned a `miniflare@5.x-alpha`. Version 1 is that same line renamed, so `*.workers.test.ts` now runs on `miniflare@5.20260820.0-alpha` and workerd `1.20260820.1`. That is dev-side only, and it is not the first alpha here: `wrangler` is a devDependency of eighteen packages under `packages/`, hoisting to one `wrangler@4.123.0` that has carried a nested 5.x-alpha for our own suites all along. The kit ships no wrangler — `pithy dev` execs the one in your repository. What the kit *does* ship is `miniflare` itself, a runtime dependency of `@pithy-sh/cli` that `pithy migrate` and `pithy seed` construct, and that stays declared at `^4.20260722.1`. So the harness and the migrator now run different workerd builds, and no common compatibility date holds them together — nothing the CLI constructs `Miniflare` with passes one. `docs/STACK.md` names that exposure rather than leaving it to be found.
  
  `packages/core/src/worker/envIsolation.workers.test.ts` is new, and pins the `process.env` a workers test sees. `@pithy-sh/core` declares no `files` and carries no `.npmignore`, so `src` packs whole and that file goes to the registry with it — the second tarball here to gain content rather than only rename it. That is core's packaging, unchanged by this commit and not a thing to fix inside it. The test-isolation gate exempts workers projects because workerd inherits nothing from the host, and that reason was a comment reporting a count from an older workerd. It is an assertion now — and the gate resolves the path it cites, so the evidence cannot be renamed away while the exemption stays green.
  
  Nothing in this repository reached for `fetchMock` from `cloudflare:test`. It went in 0.13.0 — the same single release that replaced `defineWorkersConfig`/`poolOptions.workers` with the `cloudflareTest` plugin, and the one `packages/core/vitest.workers.config.ts` names for that. 0.12.21 still exports `defineWorkersConfig` and still ships `fetchMock`; 0.13.0 exports neither. `cloudflare:test` is imported for `env`, `runInDurableObject` and `runDurableObjectAlarm`, and for nothing else.

- [`2337456`](https://github.com/pithy-sh/pithy/commit/2337456baed2faba0372d19d88489eb4ad80254b) Thanks [@kingmesal](https://github.com/kingmesal)! - A workers suite cannot see a Cloudflare credential, and the guard that says so cannot be emptied.
  
  [#198](https://github.com/pithy-sh/pithy/issues/198) stopped unit suites authenticating against a live account, and the fix exempted every `*.workers.test.ts` project on a sound reason: workerd inherits nothing from the host, so there is no ambient token to blank. That answers **inheritance** and says nothing about **declaration**. A `cloudflareTest({ miniflare: { bindings } })` entry writes a host-computed value into workerd's `process.env` by design — five configs use it for `SECRETS_ENCRYPTION_KEYS: devEncryptionKeys()`, a key minted for the test and exactly what bindings are for — and the shape one line over is `CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN`. Nothing refused it. The exemption was a door.
  
  **Two gates close it, and they are halves rather than duplicates.** `vitest.workers.setup.ts` at the repository root runs inside workerd and throws on any Cloudflare credential visible there, whatever put it in — a binding, a future pool option, a harness change nobody read. All seventeen workers projects load it. And `packages/cli/src/ci/testIsolation.test.ts` refuses a workers config that reads `process.env` at all. Neither is redundant: a declaration reading the operator's shell carries nothing on a machine with no token exported, which is every CI runner, so the runtime guard passes a real leak on exactly the machine the gate has to be trusted on. Measured — a planted `process.env.CLOUDFLARE_API_TOKEN ?? ""` ran 166 tests green with no token exported. The scan owns the declaration; the guard owns the runtime.
  
  **The runtime guard reads the bindings, not only `process.env`, because a compatibility flag decided whether those are the same thing.** A declared binding lands in `process.env` only while the config states `compatibilityFlags: ["nodejs_compat"]`. Measured on `@pithy-sh/core`: delete that one line, declare `bindings: { CLOUDFLARE_API_TOKEN: "leaked-nocompat" }`, and the whole set goes green — the scan returns `[]`, the workerd assertions pass, and the credential is fully readable from any test through `env` from `cloudflare:test`. Blindness cannot be detected from inside either: with the flag and without it, `typeof process` is `"object"`, the key set is the same seven, and `process.version` is `"v22.19.0"`. So the guard reads the bindings themselves, where no flag can hide them, and `testIsolation.test.ts` holds every workers config to the flag — a suite exercising a workerd the deployed Worker is not is worth refusing on its own.
  
  **The source scan follows the imports rather than the file name.** Its own docblock rejected a narrower rule as "walked around by a helper that reads the environment one call away", and a rule scoped to `vitest.workers.config.ts` had that hole: all seventeen import `../../vitest.shared`, where an `export const HOST_TOKEN = process.env.CLOUDFLARE_API_TOKEN ?? ""` would be invisible and would flow straight into a `bindings` entry. The population is now every repository module a config reaches, transitively — derived by walking relative imports, so the next one is covered by the commit that adds it — and a specifier the walk cannot resolve is reported rather than skipped. The stripper it reads through is string-aware for the same reason: a `//` inside a URL and a `/*` inside a `**/*` glob each forged a comment that blanked a real `process.env` read, and both were silent.
  
  **`visibleCredentialKeys` is the one new export**, on `@pithy-sh/cloudflare`'s `src/env/devVars`. It answers which of `CLOUDFLARE_ENV_KEYS` an environment carries a non-empty value for — non-empty, because `vitest.shared.ts` pins all four to `""` and the CLI's `process.env` overlay already reads a blank as unset. That module imports nothing at all, and now must keep importing nothing: it is bundled into workerd as well as run on the host, so a `node:` import in it breaks seventeen suites at collection.
  
  **The guard is gated on doing something, which for one review it was not.** Every check around it proved seventeen configs cite the file and that the file exists. Replace its body with `export {};` and all of them stay green — 18 passed in the CLI gate, 169 in `@pithy-sh/core`'s workers project — with the whole mechanism retired in silence. That is this repository's named recurring defect one level up from where the change looked for it. So the guard records its scan on `globalThis` and `packages/core/src/worker/envIsolation.workers.test.ts` reads the record back from inside workerd, where the guard runs. The throw is the one clause still held by text, and deliberately: proving it at runtime means putting a live credential into a real workers pool.
  
  **The scaffolded config is scanned too.** `templates/starter/vitest.workers.config.ts` can state neither setup file — both are absolute paths only this checkout has — so it stays out of the walk that loads configs. It does not stay out of the source scan, which names no path and forbids a text. It is the one workers config in this tree that becomes somebody else's code, so a scaffolded `bindings: { CLOUDFLARE_API_TOKEN: … }` would ship from here and reach *their* account.
  
  **Nothing changes for an adopter's own repository.** The scaffold is unchanged, and the guard is a repository-root file that `pithy init` does not copy. What moves in these tarballs is a `setupFiles` line in seventeen `vitest.workers.config.ts` files that pack with their `src`, plus the new function — no runtime code, and nothing an import of `@pithy-sh/<capability>` reaches.

- [`157bb56`](https://github.com/pithy-sh/pithy/commit/157bb5660cd6429c45d617ae79258b7bbcd872a3) Thanks [@kingmesal](https://github.com/kingmesal)! - Adding a language to email costs no configuration.
  
  **The send Worker is now built with the kit's own email copy rather than sent it.** It is a separate deploy with no request and no access to `pithy.config.ts`, so anything it does not bundle has to be stamped into it as a variable — and the kit's own Spanish was doing exactly that, on every provision run, filling 61% of Cloudflare's 5120-byte per-variable ceiling with data that changes only when the kit releases. Held beside the English it translates, the host is deployed with it and a project that overrides nothing deploys no catalog variable at all.
  
  **What travels is your diff.** Override one `email/` sentence and one sentence travels. Add a locale the kit ships and nothing travels, which is the property that makes adding languages free: the ceiling is no longer reachable by anything the kit writes, only by an override set large enough to outgrow a variable on its own.
  
  **A kit sentence still lives in exactly one place, and which package that is now follows how it reaches a reader.** `@pithy-sh/i18n` keeps what no capability can hold — the error taxonomy, whose domains are not capability names, and the screens, which are copied into an adopter's repository rather than imported. A capability keeps its own domain in every language, which is what `Capability.messages` already meant and what the domain rule already said. It also keeps principle 4 intact in both directions: no capability imports another, which a dependency edge for this data would have broken.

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

- [`af1871b`](https://github.com/pithy-sh/pithy/commit/af1871b7e467d4e69e287038deaa0023e9c94ac3) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy token mint` creates scoped, least-privilege, account-owned Cloudflare API tokens for each job and stores them where you point it — no hand-crafting tokens in the dashboard. One `ci-system` credential covers your CI pipeline and grows as capabilities declare what they need; worker-consumer tokens (like the secrets manager's) land in the CF Secrets Store. Mint, list, rotate, and revoke, all non-interactive and `--json`.
- Updated dependencies [[`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64), [`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64), [`270be6e`](https://github.com/pithy-sh/pithy/commit/270be6e9f8ea8f8c44b6bbea67f3c6ba61e67f64), [`bd6b339`](https://github.com/pithy-sh/pithy/commit/bd6b339d155ee5ec0746f42f5fb0e39d21a8f33d), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`7ec1566`](https://github.com/pithy-sh/pithy/commit/7ec15662a8c49c992d827afb26518a9304643c1e), [`bd9899e`](https://github.com/pithy-sh/pithy/commit/bd9899edc6af695a1ac795e83ff4cb073fd2d929), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`0252888`](https://github.com/pithy-sh/pithy/commit/0252888498278eac7d7b693429a32c530ea8907c), [`84beb3b`](https://github.com/pithy-sh/pithy/commit/84beb3b050b9f3643cfee9a11578a780cabd08df), [`35aabdd`](https://github.com/pithy-sh/pithy/commit/35aabdd1f1153ac0ccedff35f224cf9ac596daa2), [`5e93279`](https://github.com/pithy-sh/pithy/commit/5e9327927c0f59e1d94387f2880ddba0043ec600), [`30c6404`](https://github.com/pithy-sh/pithy/commit/30c6404bfe7b17821daf4ec9458b56939866aa14), [`e38b5ff`](https://github.com/pithy-sh/pithy/commit/e38b5ffefcf9a48e61a34da8811188bee3ea74c9), [`d597eb3`](https://github.com/pithy-sh/pithy/commit/d597eb3c6f07c8bb47f5c00c19f7402f8327a46d), [`e04870f`](https://github.com/pithy-sh/pithy/commit/e04870fab31169f0721e9625ef8609f66a0a9f5d), [`27be7e1`](https://github.com/pithy-sh/pithy/commit/27be7e18ec4b014ab9a45785ae34802920c7ccc0), [`a75a932`](https://github.com/pithy-sh/pithy/commit/a75a932b642026ed146f24bf63914ce6f0d8943f), [`da4525b`](https://github.com/pithy-sh/pithy/commit/da4525b6097fb2f8eca3a06b4a0e02ad66634b3d), [`550252e`](https://github.com/pithy-sh/pithy/commit/550252e8304bc1f9a6bf94d440c50f8a6b974616), [`3a75222`](https://github.com/pithy-sh/pithy/commit/3a752227e5030eb8f01668e1540a057b26cad163), [`7eef492`](https://github.com/pithy-sh/pithy/commit/7eef492699697a1c964da9d54059caef54c51ff9), [`704f8fa`](https://github.com/pithy-sh/pithy/commit/704f8faf6e94aafe115df7d74ac34b1f868b211f), [`08c317c`](https://github.com/pithy-sh/pithy/commit/08c317cd8b897be5e744c7d3483f4126f67b3b8a), [`57c6df1`](https://github.com/pithy-sh/pithy/commit/57c6df11e5e553de8b034aba66db929dbd165c3e), [`0f912a2`](https://github.com/pithy-sh/pithy/commit/0f912a2677ea731d16659cf6d3f5e98b11d3c53f), [`953ff0e`](https://github.com/pithy-sh/pithy/commit/953ff0e3939024c1c00beb95fcb900a9ac22497a), [`16115c4`](https://github.com/pithy-sh/pithy/commit/16115c463287cd9222aaa05f9658020e43ec41b7), [`973d79f`](https://github.com/pithy-sh/pithy/commit/973d79ffbd0f79ff63a2055fd41d44c4529f0a6d), [`67a367b`](https://github.com/pithy-sh/pithy/commit/67a367bb1a52e9120b86f4947e9e4c43451d54e8), [`b0275f0`](https://github.com/pithy-sh/pithy/commit/b0275f0fef37a3c6434df108958c1e2a2bc9ee1e), [`2d014a2`](https://github.com/pithy-sh/pithy/commit/2d014a29940281261a79deaba2d24a61339e3d80), [`3609c2a`](https://github.com/pithy-sh/pithy/commit/3609c2a56e7388e1931dcb52be74390df38d6472), [`1cf67d1`](https://github.com/pithy-sh/pithy/commit/1cf67d1a8f6e94be70643d6e3c4779eb0913612c), [`6ba91d8`](https://github.com/pithy-sh/pithy/commit/6ba91d8f967bd42460a81338a3629ce08b51b8a9), [`3ad79d5`](https://github.com/pithy-sh/pithy/commit/3ad79d588d0dbac87003bdbf452443775529d7a3), [`df8362f`](https://github.com/pithy-sh/pithy/commit/df8362f77007dbd9b3248785eaab0231967426ea), [`d0e1744`](https://github.com/pithy-sh/pithy/commit/d0e1744f75cd0520252d36efb7309875fe678327), [`fa29441`](https://github.com/pithy-sh/pithy/commit/fa294411c8169e47f639c92e915fb248110bac08), [`19312ab`](https://github.com/pithy-sh/pithy/commit/19312aba66567a06fa46ef3394711eadd3f8bd1e), [`ffb4dfe`](https://github.com/pithy-sh/pithy/commit/ffb4dfe135a3b3bb306d9ba7a14aaa7103db14e2), [`de57027`](https://github.com/pithy-sh/pithy/commit/de57027baf1d17e3554ba7da0821224fc2457bb1), [`84e3325`](https://github.com/pithy-sh/pithy/commit/84e332579c3ce5ac2c8e0d4f5e7134a4d8105413), [`513483b`](https://github.com/pithy-sh/pithy/commit/513483b8476fd6c32ea5e880211b869a2bb8a7cb), [`3bca514`](https://github.com/pithy-sh/pithy/commit/3bca514e9bfbe1bab8ddc62a8da622af252780ea), [`5f1dd10`](https://github.com/pithy-sh/pithy/commit/5f1dd10965494118a94ef5f0f11c1fd8726b9674), [`fc7f19f`](https://github.com/pithy-sh/pithy/commit/fc7f19f6a4248eef00c98d6e907a14846a99a169), [`6e3c977`](https://github.com/pithy-sh/pithy/commit/6e3c977fe0aa7d0644aeac8a07c4032b5432d764), [`fe6081a`](https://github.com/pithy-sh/pithy/commit/fe6081a7d517789e81b7772ed2dea7a56a2fb745), [`bc3c8ec`](https://github.com/pithy-sh/pithy/commit/bc3c8ec8efb26028878aaf5bac1d276ff159149e), [`cd5c150`](https://github.com/pithy-sh/pithy/commit/cd5c1504739fbf39513cd5b0dc469093007df903), [`5ff5dd1`](https://github.com/pithy-sh/pithy/commit/5ff5dd1ad98c9ab469436c7fa2425e38c0662a18), [`b1bf0fb`](https://github.com/pithy-sh/pithy/commit/b1bf0fbee38e1f2e3854b529502e8046f7327f49), [`a2a6e83`](https://github.com/pithy-sh/pithy/commit/a2a6e832b2fde486dc1dfd3fe1e47189d7b872c4), [`52a7896`](https://github.com/pithy-sh/pithy/commit/52a7896a425163dd00c751fa9928d4b48e7b177f), [`0d14086`](https://github.com/pithy-sh/pithy/commit/0d140860f5907f04fc362f9f9e4debe2b21328e9), [`97cd84a`](https://github.com/pithy-sh/pithy/commit/97cd84ad01b94e6392de31f48eee7fcd7d23d653), [`a35e37b`](https://github.com/pithy-sh/pithy/commit/a35e37b0b5f9116ecfa633b8f8df968ce67d964d), [`bc1ddf1`](https://github.com/pithy-sh/pithy/commit/bc1ddf137d253790dc74633b09cb505fb1865bd6), [`47e40ff`](https://github.com/pithy-sh/pithy/commit/47e40ff274e03100da64b87f5af190bf3025f2e4), [`36a66e7`](https://github.com/pithy-sh/pithy/commit/36a66e70630552c86722c71e62783a42cc094f27), [`36a66e7`](https://github.com/pithy-sh/pithy/commit/36a66e70630552c86722c71e62783a42cc094f27), [`2ea39d9`](https://github.com/pithy-sh/pithy/commit/2ea39d946f458d78a25fa54f47584cd98a982dfc), [`2ea39d9`](https://github.com/pithy-sh/pithy/commit/2ea39d946f458d78a25fa54f47584cd98a982dfc), [`0986bda`](https://github.com/pithy-sh/pithy/commit/0986bdaac380f740c1fbc2953078f5e23137f356), [`0133b53`](https://github.com/pithy-sh/pithy/commit/0133b53ccec0eb03664bb3ff289a19f4c716d33c), [`8c90e2c`](https://github.com/pithy-sh/pithy/commit/8c90e2c5b22b5a16e8372450af0d8068cfdacd29), [`4ef5951`](https://github.com/pithy-sh/pithy/commit/4ef595178dddfc38e128f16c560cb9aa7769f1ae), [`05fb8b4`](https://github.com/pithy-sh/pithy/commit/05fb8b4c83d0cd2aa923709cc0dac00010b1971d), [`55af6d2`](https://github.com/pithy-sh/pithy/commit/55af6d2e421b8f476901e914124648e0c0ba0334), [`802513a`](https://github.com/pithy-sh/pithy/commit/802513a473828eee404b08d328a912b6b1faa8a4), [`31a7620`](https://github.com/pithy-sh/pithy/commit/31a7620a6bc5a05d43a4ec00cb4395af28fff0a5), [`2337456`](https://github.com/pithy-sh/pithy/commit/2337456baed2faba0372d19d88489eb4ad80254b), [`31dd6e9`](https://github.com/pithy-sh/pithy/commit/31dd6e935b157a5dac4d23eec9ca2f5b60b4f3b3), [`1071ace`](https://github.com/pithy-sh/pithy/commit/1071aceaad8a9d9e4acc9ac8b14c239cdc6ffe31), [`c9f2016`](https://github.com/pithy-sh/pithy/commit/c9f2016f3472213f9360bce740cac969f1efb632), [`a9d0368`](https://github.com/pithy-sh/pithy/commit/a9d0368637888d18a136251e41e97de3dd08347b), [`067355c`](https://github.com/pithy-sh/pithy/commit/067355c9eb378744ea2f98a368a5f46a07e74fca), [`818a596`](https://github.com/pithy-sh/pithy/commit/818a59624d1b2fa4370cd713abb66f3bdbbc746f), [`829ead9`](https://github.com/pithy-sh/pithy/commit/829ead903f8b41574f3581d659761e88a2d56d9a), [`b9219d8`](https://github.com/pithy-sh/pithy/commit/b9219d83ab90b7bc69ede9b590f2cc7ee5855d35), [`2bfb410`](https://github.com/pithy-sh/pithy/commit/2bfb41068b43979e5ff127b20bb5193b7a724410), [`aaaeeff`](https://github.com/pithy-sh/pithy/commit/aaaeeffce8e921e2dbf71e946768cffd1da6cace), [`bb65b40`](https://github.com/pithy-sh/pithy/commit/bb65b409a2c1fcdf262de7d39c00314ff135979c), [`dd224b1`](https://github.com/pithy-sh/pithy/commit/dd224b1aeffcb0bc9b0c105015acc5b460817d94), [`3c8ffb3`](https://github.com/pithy-sh/pithy/commit/3c8ffb30480595354e83447c8dda2e2e9611f4a1), [`0ee382b`](https://github.com/pithy-sh/pithy/commit/0ee382b9c6eafbbe42f79fd9ac225ed11bbfb03f), [`fcb9502`](https://github.com/pithy-sh/pithy/commit/fcb950247371ca44c978b600d5bc1bdbd72b93b9), [`1f6afb8`](https://github.com/pithy-sh/pithy/commit/1f6afb89661b03639018c6854616d8a26931d24b), [`c645d19`](https://github.com/pithy-sh/pithy/commit/c645d190022da1bde420d1f03c30bbd98f007234), [`c58405e`](https://github.com/pithy-sh/pithy/commit/c58405ef35bf57cbd0ddf70c5f8651bba90d6b4f), [`67d2cc4`](https://github.com/pithy-sh/pithy/commit/67d2cc4633f0fd66e328092e2aabce1dead48713), [`5668f08`](https://github.com/pithy-sh/pithy/commit/5668f0874a8df0fa9ad8477f3e1b48b46c181054), [`a4ab423`](https://github.com/pithy-sh/pithy/commit/a4ab423f07fd8d77061930c602444d5e9562d208), [`6f31178`](https://github.com/pithy-sh/pithy/commit/6f311786f8e2784d4fae7d95c9070e16e37e48c5), [`288848e`](https://github.com/pithy-sh/pithy/commit/288848e849f2aadf1f9444b3db03d94b781a0e1b), [`d74ce14`](https://github.com/pithy-sh/pithy/commit/d74ce140f5c19848eb7415d6b6ee86815107f83c), [`14ea4eb`](https://github.com/pithy-sh/pithy/commit/14ea4ebc48d29c0ee4bce102998afdadba39458f), [`af1871b`](https://github.com/pithy-sh/pithy/commit/af1871b7e467d4e69e287038deaa0023e9c94ac3), [`e92a9a0`](https://github.com/pithy-sh/pithy/commit/e92a9a0d3658745909e36d7d4c42a53716351653), [`535755a`](https://github.com/pithy-sh/pithy/commit/535755a799a16e290b745eb18cf50aba6113bbbe), [`a9fe34f`](https://github.com/pithy-sh/pithy/commit/a9fe34f7d3a1ec4bb881de3604b0f37d7ebcf982), [`f238b0a`](https://github.com/pithy-sh/pithy/commit/f238b0a63d16608bf203ffc763f800f29d535a80), [`b22db91`](https://github.com/pithy-sh/pithy/commit/b22db91d2dcd39b4c95bd53f082c98e5df952fff), [`0ad7c74`](https://github.com/pithy-sh/pithy/commit/0ad7c744a8898824e1dc9de075afec7dd81f079a), [`4b57172`](https://github.com/pithy-sh/pithy/commit/4b57172c27bf872d751f1bbe48eff412aedb9c02), [`2811006`](https://github.com/pithy-sh/pithy/commit/2811006b836a63d56002e0858ec6db697698807e), [`d42946d`](https://github.com/pithy-sh/pithy/commit/d42946d4ad2c6b78240fb99f29fb85dc5ff30ae2), [`309a384`](https://github.com/pithy-sh/pithy/commit/309a38476c57f4d33e01f67cc08f06436bf292e2), [`5dc508a`](https://github.com/pithy-sh/pithy/commit/5dc508a20d19c6e03beca35b799df8df9e772252), [`241ce03`](https://github.com/pithy-sh/pithy/commit/241ce0371d16cd9883ac7fdb7badc04247ca3a04), [`fdba68c`](https://github.com/pithy-sh/pithy/commit/fdba68c1daffe094d566b0f37ba305ca2f715f85), [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729), [`e5b8a60`](https://github.com/pithy-sh/pithy/commit/e5b8a6072612d8e0a331833c0bc6e2b7c86b9ce4), [`14ea4eb`](https://github.com/pithy-sh/pithy/commit/14ea4ebc48d29c0ee4bce102998afdadba39458f), [`5d69fb5`](https://github.com/pithy-sh/pithy/commit/5d69fb57c06d6a8d28a2bce43ccc3cf6e0c04097), [`d60788a`](https://github.com/pithy-sh/pithy/commit/d60788ac98e4317368156bdac438cebd621788a2), [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6), [`16163db`](https://github.com/pithy-sh/pithy/commit/16163dbc7ef1e4a2f01410edc94253f406fcd503), [`1e8c8c7`](https://github.com/pithy-sh/pithy/commit/1e8c8c7f80ca5f3b96ad48c859c90ac264c6c3f3), [`532e438`](https://github.com/pithy-sh/pithy/commit/532e4381fe863d723734cb16841411d5d7541c52), [`96e5f51`](https://github.com/pithy-sh/pithy/commit/96e5f5120fd496665bb1019d8465183ae9e02e5a), [`24ae9cd`](https://github.com/pithy-sh/pithy/commit/24ae9cd339894399b424506902bcf7076ff6530b), [`9b5f242`](https://github.com/pithy-sh/pithy/commit/9b5f242a1e522feb1f7c04d7357bcdbc590bce9d), [`b84ec9e`](https://github.com/pithy-sh/pithy/commit/b84ec9ec2b785d4756067f6fdc8c4780bf978e1e), [`0bb29e2`](https://github.com/pithy-sh/pithy/commit/0bb29e26617e3003ea1229415b623e0bb658f205), [`6d17f2c`](https://github.com/pithy-sh/pithy/commit/6d17f2cc6fb964993cd6005115834c3ad1540ee6), [`20c4f6c`](https://github.com/pithy-sh/pithy/commit/20c4f6c55b628318a700840ca9584b433eeaca3d), [`3c011eb`](https://github.com/pithy-sh/pithy/commit/3c011eba0febe0f9c2a179388e48905beae17e1e), [`3a65e71`](https://github.com/pithy-sh/pithy/commit/3a65e71641d23d34a73d0b73128c7c02f0e65410), [`6f31178`](https://github.com/pithy-sh/pithy/commit/6f311786f8e2784d4fae7d95c9070e16e37e48c5), [`3a65e71`](https://github.com/pithy-sh/pithy/commit/3a65e71641d23d34a73d0b73128c7c02f0e65410)]:
  - @pithy-sh/core@0.1.0
  - @pithy-sh/secrets@0.1.0
