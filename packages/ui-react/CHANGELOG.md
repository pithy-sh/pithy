# @pithy-sh/ui-react

## 0.10.0

### Minor Changes

- [#1154](https://github.com/pithy-sh/pithy/pull/1154) [`86230c2`](https://github.com/pithy-sh/pithy/commit/86230c27294dc312849fd45935327ffb97e186db) Thanks [@kingmesal](https://github.com/kingmesal)! - Guests can now have accounts. Turn on `methods.guest` and an app gets one on first launch, gated by attestation. Add an email later and the account keeps its id.

## 0.9.0

### Minor Changes

- [#1075](https://github.com/pithy-sh/pithy/pull/1075) [`391b42a`](https://github.com/pithy-sh/pithy/commit/391b42a3cc2793dd9366b58ad50c105af96a0a72) Thanks [@kingmesal](https://github.com/kingmesal)! - `auth({ methods: { magicLink, emailOtp } })` turns email sign-in off, routes and all, or on in one environment only.

## 0.8.0

### Minor Changes

- [#1040](https://github.com/pithy-sh/pithy/pull/1040) [`7c74c34`](https://github.com/pithy-sh/pithy/commit/7c74c34fce219f30fa5aa6e5e2e8e25372049770) Thanks [@kingmesal](https://github.com/kingmesal)! - The React Native app attests on iOS and Android, and names the gate's refusal instead of a bare 403.

## 0.7.1

### Patch Changes

- [#967](https://github.com/pithy-sh/pithy/pull/967) [`398a62d`](https://github.com/pithy-sh/pithy/commit/398a62dd087756074971bfe73348f5eba34af805) Thanks [@kingmesal](https://github.com/kingmesal)! - Signing out in a scaffolded app says so when the session did not end, and leaves the person where they are.

- [#970](https://github.com/pithy-sh/pithy/pull/970) [`6a6dadf`](https://github.com/pithy-sh/pithy/commit/6a6dadf73a2f9332800f0653b7e90da84911dbb8) Thanks [@kingmesal](https://github.com/kingmesal)! - An Expo app's web build opens a deep link on its own screen under pithy dev, not on Home. The screens under `<PithyLocale>` no longer remount when the catalog lands, in the React and the Expo app.

## 0.7.0

### Minor Changes

- [#939](https://github.com/pithy-sh/pithy/pull/939) [`c286341`](https://github.com/pithy-sh/pithy/commit/c28634177e572427971b44afde974c5ebdb27ac1) Thanks [@kingmesal](https://github.com/kingmesal)! - Every tracked link email mints is now sealed, an unsubscribe link opens a page whose button opts out with any reason in the form body, and the code screen keeps the address out of its URL, so no request log learns who a link was for.
  
  Security: The recipient's email address rode in every click, open and unsubscribe URL as decodable base64url, the recipient's opt-out reason in the unsubscribe query string, and the address in the OTP screen's query string, so each was written to the customer's request logs.

## 0.6.0

### Minor Changes

- [#863](https://github.com/pithy-sh/pithy/pull/863) [`a0330f0`](https://github.com/pithy-sh/pithy/commit/a0330f072bba28704301326f0b605e76a2fe6278) Thanks [@kingmesal](https://github.com/kingmesal)! - Your app can now expose an MCP endpoint of its own, so your users' agents reach exactly the routes their role allows — authorized as the person they act for, with nothing new to gate.

- [#858](https://github.com/pithy-sh/pithy/pull/858) [`7a1664c`](https://github.com/pithy-sh/pithy/commit/7a1664c445e6f84fc5ab55c1b30c8ec2e73fe426) Thanks [@kingmesal](https://github.com/kingmesal)! - Record consent the way a regulator asks to see it, from a checkbox to a signed authorization with its exact document and expiry, for visitors and accounts alike, and email's tracking and marketing mail follow it automatically.

- [#875](https://github.com/pithy-sh/pithy/pull/875) [`88a0ce9`](https://github.com/pithy-sh/pithy/commit/88a0ce99a5c9f01953ff94d03e3b9fd4ee3be12d) Thanks [@kingmesal](https://github.com/kingmesal)! - The agent endpoint accepts a Client ID Metadata Document, the registration the MCP spec now prefers, and still takes dynamic registration from older clients.

- [#869](https://github.com/pithy-sh/pithy/pull/869) [`a7dfe1c`](https://github.com/pithy-sh/pithy/commit/a7dfe1c18f4cec94ab3ee09be752f822b49ee047) Thanks [@kingmesal](https://github.com/kingmesal)! - Kit screens load data through `useRead` and run calls through `useAction` from `@pithy-sh/ui-core`, which `@pithy-sh/ui-react` re-exports for screens scaffolded before it, and a lint rule keeps raw `useEffect` out of kit code.

- [#879](https://github.com/pithy-sh/pithy/pull/879) [`3bf6b34`](https://github.com/pithy-sh/pithy/commit/3bf6b3483ee1f6cbf1b8e9cd96f57a557b336ca1) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy ui add react-native` gives an Expo app the kit's screens, session and checkout on iOS, Android and the web, from one codebase.

### Patch Changes

- [#889](https://github.com/pithy-sh/pithy/pull/889) [`da603f4`](https://github.com/pithy-sh/pithy/commit/da603f47a0a96c4c7b8eaba2528c95021e6f9cef) Thanks [@kingmesal](https://github.com/kingmesal)! - A React Native app's web build uses the Turnstile sitekey of the environment it is built for, and the consent screens follow a custom consent base path on the web and on a phone.
- Updated dependencies [[`da603f4`](https://github.com/pithy-sh/pithy/commit/da603f47a0a96c4c7b8eaba2528c95021e6f9cef), [`3bf6b34`](https://github.com/pithy-sh/pithy/commit/3bf6b3483ee1f6cbf1b8e9cd96f57a557b336ca1)]:
  - @pithy-sh/ui-core@0.1.0

## 0.5.0

### Minor Changes

- [#809](https://github.com/pithy-sh/pithy/pull/809) [`4ea8960`](https://github.com/pithy-sh/pithy/commit/4ea8960e54418748aea3ac5864ec61c7573ce4a3) Thanks [@kingmesal](https://github.com/kingmesal)! - Suspend, reinstate or delete an organization, with the same window and restore a user gets. A member of other organizations keeps those: the suspended one simply stops being theirs.

## 0.4.0

### Minor Changes

- [#800](https://github.com/pithy-sh/pithy/pull/800) [`69b84a8`](https://github.com/pithy-sh/pithy/commit/69b84a8d9b9016969ff317825e398a739fb525c3) Thanks [@kingmesal](https://github.com/kingmesal)! - An account can be suspended or deleted, and the kit enforces it: two error codes a client can render, scoped control-plane grants, a recorded history, and the screens and mail to match.

- [#799](https://github.com/pithy-sh/pithy/pull/799) [`1b2b263`](https://github.com/pithy-sh/pithy/commit/1b2b2631fecd61533f1a668631131444de3700fc) Thanks [@kingmesal](https://github.com/kingmesal)! - Sign in with Microsoft — work, school, or personal accounts, optional per app. Entra ID cannot vouch for an email it did not verify, so Pithy verifies it before linking.

## 0.3.3

### Patch Changes

- [#781](https://github.com/pithy-sh/pithy/pull/781) [`8b9c185`](https://github.com/pithy-sh/pithy/commit/8b9c185a6a9ca6f4a0cbfcdb89632cd0091fc65e) Thanks [@kingmesal](https://github.com/kingmesal)! - Name your tiers and say what they buy. Declare each entitlement once — display name, numbered quotas, boolean features — and read an allowance with `quota()` without knowing which plan the caller is on. Shade any number for one customer from the control plane without taking them off their plan, with a reason on the record and a ceiling you set, or grant one subject the whole product with `unrestricted`, which keeps meaning everything as you add more. The kit counts and refuses what it already stores: emails, bytes, media. Or bill by a count your code owns — payments reports it to the store each period, or each day at its peak, and never tries to count your members for you.

## 0.3.2

### Patch Changes

- [`c08a026`](https://github.com/pithy-sh/pithy/commit/c08a0266b40d7f37e12960faa1fcb50196249d4d) Thanks [@kingmesal](https://github.com/kingmesal)! - A project scaffolded with `pithy ui add react` now pre-bundles the kit as one chunk in development, so `pithy dev` serves its first request sooner.

## 0.3.1

### Patch Changes

- [#631](https://github.com/pithy-sh/pithy/pull/631) [`6a12e7b`](https://github.com/pithy-sh/pithy/commit/6a12e7b761f29f4a8113eebfdc062b1dbb8e8a6b) Thanks [@kingmesal](https://github.com/kingmesal)! - A refused social sign-in is now decided before Better Auth branches, so the two codes that told an attacker whether an account existed are never produced at all.
  
  Security: a refused social sign-in answered with a different code depending on whether an account existed at the address the provider asserted — `account_not_linked` only when a user row matched, `signup_disabled` only when none did — so pressing a provider button and reading the `Location` header enumerated accounts with no page load, needing one GitHub account and none on the target. It worked against `allowSignUp: false`, the configuration the kit's own guidance recommends, so the projects that followed the advice were the exposed ones.
  
  `account_not_linked` was returned only when a user row matched the provider-resolved address and `signup_disabled` only when none did. GitHub will assert any address its holder has typed in, verified or not, so the question could be asked about anybody. It worked against `allowSignUp: false`, the configuration the kit's own guidance recommends, so the projects that followed the advice were the exposed ones.
  
  **The refusal is now decided before Better Auth branches, so neither code is produced at all.** A kit plugin decorates `getUserInfo` on each provider object Better Auth has already built — wrapping it, never replacing it — and between that call and `handleOAuthUserInfo` there is nothing else. An identity already attached to an account signs in; an identity whose provider-**verified** address matches an account is linked and signed in; anything else is one refusal, the same one every time.
  
  Wrapping rather than replacing is what keeps it honest. Each provider's own resolver still runs, so no profile fetch is reimplemented — and `mapProfileToUser` is applied inside it, so the wrapper reads the effective verified flag by construction. Facebook, whose address is asserted verified for a documented reason and whose OAuth payload carries no `email_verified` claim at all, needs no special case.
  
  **Who gets in does not change.** Somebody who signed up with a magic link, presses Google — or GitHub, or Apple, or Facebook — and whose provider-verified address matches their account is linked and signed in on the first attempt, exactly as before. That is asserted per provider, driven end to end, with `allowSignUp` either way.
  
  The reason for a refusal survives server-side: it reaches `pithy_audit_events` as its own outcome with the true cause, which no 302 ever carried, because a 302 is also what a completed sign-in answers with.
  
  Also hardened on the way in: `errorCallbackURL` is normalized before Better Auth stores it — fragments, pre-existing `error` parameters and shapes that cannot be reasoned about are refused at the door — across both the body and the query, with one decoder mirroring `better-call`'s own and a gate that executes the real dependency rather than a model of it. A Better Auth plugin that surfaces callback refusals through a transport the capability cannot reach is refused at composition rather than silently uncovered.

## 0.3.0

### Minor Changes

- [#562](https://github.com/pithy-sh/pithy/pull/562) [`f254c69`](https://github.com/pithy-sh/pithy/commit/f254c6920976cd0b01a4d97e78291f6ee2344469) Thanks [@kingmesal](https://github.com/kingmesal)! - The sign-in screen stops promising an account a provider will refuse.
  
  With email sign-up on and `github: { allowSignUp: false }` — the configuration per-provider sign-up exists for — the screen said "Signing in creates one." directly beneath a GitHub button that would refuse. True of the link, false of the button, and the reader found out after a full round trip to GitHub.
  
  Each provider's sign-up policy now reaches the browser, so the sentence can say which half it means. Nothing changes for a project where everything may sign up.
  
  A copied screen predating the field reads it as absent, which means "no provider refuses" — what every project's behavior was until now.

## 0.2.0

### Minor Changes

- [#557](https://github.com/pithy-sh/pithy/pull/557) [`a65cc8f`](https://github.com/pithy-sh/pithy/commit/a65cc8f4b55d6ee584e87b2a743b34bc9d4e4465) Thanks [@kingmesal](https://github.com/kingmesal)! - GitHub sign-in no longer mints a second, empty account.
  
  A GitHub account whose primary address is not the one you signed up with matched nothing here, and signing in created a fresh user beside your real one. That is most people's GitHub — a personal primary with the work address secondary — and there was no way to say "GitHub may sign people in, but not create accounts."
  
  `allowSignUp` is now per provider, so a project can let email create accounts while GitHub only signs existing ones in. A GitHub sign-in matching no account refuses and mints nothing, and the sign-in screen explains why in three sentences: what GitHub told us, that a secondary address will not do it, and the remedy. A bare refusal would send somebody to verify an address that is already correct.
  
  The resolution rule is the kit's now, and yours to replace with `auth({ resolveGithubUserInfo })`. It reads the primary and only the primary, reports GitHub's own per-address verified flag rather than asserting one, and fails closed when GitHub does not answer — so an outage reads as an outage instead of "your account does not exist."
  
  A provider is also no longer the last way in. Magic link is unconditional here, so unlinking the only connected provider is allowed — which is what makes an account stranded by the old behavior recoverable without a merge rule: sign in to it by email, disconnect GitHub, then connect it where it belongs.
  
  Connecting a GitHub whose primary differs from your account's address is still refused, deliberately, and `docs/github-oauth.md` says what that is waiting on.

## 0.1.4

### Patch Changes

- [`1b3a116`](https://github.com/pithy-sh/pithy/commit/1b3a116e2f21d9c80fa1e494270205f7f8224c2c) Thanks [@kingmesal](https://github.com/kingmesal)! - Every distributed file carries its SPDX notice.
  
  The source stamper has always run on `src`. Nothing stamped what is built from it — tsdown drops a file's leading comment on emit, and `tsc --emitDeclarationOnly` drops one that is not attached to a declaration — so the `.js` and `.d.ts` an adopter actually opens carried no notice while every source file did. The tarballs have always shipped `LICENSE` and declared a license, so nothing was ever unlicensed; what was missing is the notice on the artifact.
  
  Both halves are stamped now, from **the package's own declared license**, through the same `buildHeader` that writes source. `@pithy-sh/audit` is `FSL-1.1-MIT`, so this is not a formality: a notice fixed at MIT would have put the wrong terms on its compiled output while its source read correctly.
  
  `bun run verify-published` refuses a tarball shipping a `dist` file without one.
  
  No code changed in this release for most of these packages — the bytes differ only by the two comment lines at the top of each built file.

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

## 0.1.2

### Patch Changes

- [`b8673f3`](https://github.com/pithy-sh/pithy/commit/b8673f3a08377ecaff9f43aad600d6aae0660ef4) Thanks [@kingmesal](https://github.com/kingmesal)! - Every package installs from npm. Twenty of them did not.
  
  `0.1.0` and `0.1.1` published their dependencies on sibling packages as `workspace:*`. That is a Bun, pnpm and yarn convention, and **npm does not implement it** — measured both ways, `npm pack` leaves it verbatim from the package directory and from the repository root with `-w`. Changesets publishes through `npm publish`, so the range reached the registry unrewritten and no resolver could do anything with it. `bun add @pithy-sh/cli` failed before installing anything. Only `core` and `ui-react` worked, because they depend on no sibling.
  
  Internal dependencies now carry a concrete range, which Changesets already maintains across releases, and which still resolves to the workspace locally — a package's siblings link exactly as before.
  
  **Nothing in this repository could have caught it.** Every test here runs inside the workspace, where `workspace:*` resolves perfectly; the range is only wrong once it leaves. So the check moved to where the evidence is: `verify-published` now extracts the manifest from a real tarball rather than reading the one on disk, and fails on a workspace range in anything a consumer installs. A devDependency keeps it, because a consumer never installs one.

## 0.1.1

### Patch Changes

- [`dfda7b2`](https://github.com/pithy-sh/pithy/commit/dfda7b25c897f3fe30ad7d498dde1216a25edc09) Thanks [@kingmesal](https://github.com/kingmesal)! - Released from CI, with provenance.
  
  Every package's first release was cut from a laptop, and a laptop has no OIDC identity to attest with — so `0.1.0` carries no provenance. This one is built and published by the release workflow over npm trusted publishing, so `npm audit signatures` can verify each tarball came from this repository, from `main`, from the workflow that claims it.
  
  No code changed. The difference is what an adopter can prove about what they installed.

## 0.1.0

### Minor Changes

- [#314](https://github.com/pithy-sh/pithy/pull/314) [`5d2eae2`](https://github.com/pithy-sh/pithy/commit/5d2eae2d68a3f7cb03f0bbd9164a21bf1324b414) Thanks [@kingmesal](https://github.com/kingmesal)! - Sell through Lemon Squeezy. A fourth payments rail — hosted checkout, the customer portal, signed webhooks, and reconciliation — resolving to the same entitlements as Apple, Google, and Stripe, with the merchant of record handling your tax.
  
  Apple, Google, and Stripe all leave the adopter as merchant of record: you own the tax registration, the VAT thresholds, the invoices, and the chargebacks. Lemon Squeezy owns all of it. That is the whole reason to reach for this rail, and it is a commercial difference rather than a technical one — the entitlements it produces are the same entitlements, resolved by the same writer.
  
  `rails.lemonSqueezy` turns it on, a product carries `lemonSqueezy: { variantId }`, and the credential bundle gains an optional `lemonSqueezy` block with `apiKey`, `webhookSecret`, and `storeId`. `POST /payments/webhooks/lemon-squeezy` takes the deliveries. `/checkout` and `/portal` now pick a rail from the product's declared blocks rather than assuming Stripe, and a product sold on both takes a `rail` field — which a client may name, because a rail decides who takes the money and not how much or on whose behalf.
  
  **Two things about this store are unlike the other three, and both are visible in your data.** Lemon Squeezy numbers each object type from one, so ids are namespaced in `provider_transaction_id` — `subscription:90001`, `subscription_invoice:8001`, `order:7001` — because a bare id would fuse an order and an invoice into one row. And it splits money from subscription state at the source, with no latest-invoice pointer to join them by, so a subscription writes one `role = 'state'` row carrying access and one `role = 'charge'` row per billing invoice carrying the money. Only `charge` rows fulfill a `grants` clause, so N renewals credit exactly N times.
  
  `role` is new on `pithy_payments_purchases` and defaults to `charge`, which is what every other rail writes for every row.
  
  Its webhook signature is a bare HMAC over the received bytes with no timestamp, so there is no freshness window to enforce and the verifier takes no clock — replay protection rests entirely on the existing `UNIQUE (rail, providerEventId)` insert. A refund revokes: Lemon Squeezy issues them on its own for a chargeback or a tax dispute, and the entitlement goes back with the money. A store shared between `dev` and `staging` is fenced by an environment stamp the checkout writes and the rail reads back, so one deployment never projects another's purchases.
  
  There is no client-submittable receipt. Lemon Squeezy order ids are sequential integers, so `verify` refuses rather than letting any authenticated caller claim an order by counting; purchases land through the webhook alone, and a return page shows a pending state instead of posting a receipt.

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

- [`6bed5b6`](https://github.com/pithy-sh/pithy/commit/6bed5b6f4e88628dd789dec5b3ca77c4cf492e72) Thanks [@kingmesal](https://github.com/kingmesal)! - Support publishes a client-safe projection. `virtual:pithy/support` carries the mount path and the submission bounds, so a browser stops writing its own copy of both.
  
  `POST {basePath}/feedback` is the one route on this capability an end user's client calls, and until now the only way for that client to know where it was mounted was to hardcode the path. Move `basePath` in `pithy.config.ts` and the Worker mounts elsewhere while the client keeps posting to `/support/feedback`, which answers 404 — and a 404 on a write reads to the person pressing Send as *the request did not go*, indistinguishable from a server that is down. Nothing in either program fails to compile.
  
  ```ts
  import support from "virtual:pithy/support";
  
  if (support.enabled) {
    await fetch(`${support.basePath}/feedback`, { method: "POST", /* … */ });
  }
  ```
  
  Beside `basePath` are the bounds a compose form should hold somebody to before it lets them send: `submission.maxSubjectChars`, `submission.maxBodyChars`, and `submission.attachments` — `maxCount`, `maxBytes`, `allowedContentTypes`, or `null` when attachments are off and no file picker should render. A form that stops at 200 characters because the handler refuses at 200 characters is a better form than one that finds out afterwards.
  
  **`{ enabled: false }` when `submission.enabled` is false.** The feedback routes are not mounted then — they answer 404 — so a browser has nothing here to call and no use for a path. A screen branches once, exactly as it does for a payments catalog with nothing in it.
  
  **The taxonomy is deliberately not projected.** A category's value is the instruction a model reads and it lands in the prompt verbatim: prompt input written for a classifier, not copy for a chooser, and an adopter's UI wants its own words for a category either way. Nor are the inbox addresses, the canned replies, the classifier settings, the mail path's bounds, or `maxPerAccountPerHour` — a rate no client can pre-enforce honestly, since the count lives in D1 and the server's refusal is the only truth about it.
  
  The scaffold's `client-env.d.ts` declares the module, so a screen written later type-checks with no path mapping.

- [#417](https://github.com/pithy-sh/pithy/pull/417) [`36a66e7`](https://github.com/pithy-sh/pithy/commit/36a66e70630552c86722c71e62783a42cc094f27) Thanks [@kingmesal](https://github.com/kingmesal)! - The scaffolded SPA router reads and writes the query string.
  
  `usePath()` had no counterpart for `window.location.search`, and there was no `replace`. A screen whose state belongs in the address bar but not in the route had nowhere to put it, so it stayed in `useState` where history could not see it and the back button left the application. `pithy-sh/dashboard` is exactly that shape — a rail, an index and a record on one screen, where which kind and which row are navigation but neither is a route, because the rail is composed from a customer's manifest and `/users/usr_9f2c` would be a pattern for a set that may not exist on the next connection.
  
  Four exports, all against the `popstate` subscription that was already there. `useSearch()` returns `window.location.search` verbatim — the leading `?`, or `""`. `useSearchParam(name)` returns one decoded value, or `null`. `replace(to)` swaps the current entry rather than pushing one. `updateSearch(patch, options?)` sets a key for a string, clears it for `null`, and leaves everything else alone.
  
  **Both readers hand back primitives, and that is the decision.** A `URLSearchParams` is a new object every render, so every `useMemo`, `useEffect` and `useCallback` downstream of one re-runs forever.
  
  **`updateSearch` exists because the hand-rolled version has a trap that every call site meets separately.** Writing one parameter means reading the query, parsing it, setting a key, serializing it, and joining it back onto the path — and the join is where it goes wrong. `window.location.search` is `""` and never `"?"`, so a writer that appends a bare `?` after clearing its last parameter produces a URL that never equals the current one: every repeat call pushes another entry, and Back then walks through them one at a time without the page ever changing. Carrying the hash across is the other half nobody remembers. Both are handled once, here.
  
  `replace` is for a correction the reader did not make — a selection clamped back to nothing, a kind that left the manifest. Pushing one of those puts a state nobody chose into the back stack, and Back then lands on it and it is corrected again, forever. A place the reader *chose* to go is a push, which is why `<Link>` has no `replace`.
  
  `routes/pithy/otp.tsx` reads its prefilled address through `useSearchParam` now. It was the one template screen touching `window.location` directly, and it happened to work only because nothing navigates within that screen — a property of today's screens rather than of the router.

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

- [#86](https://github.com/pithy-sh/pithy/pull/86) [`0ee382b`](https://github.com/pithy-sh/pithy/commit/0ee382b9c6eafbbe42f79fd9ac225ed11bbfb03f) Thanks [@kingmesal](https://github.com/kingmesal)! - New package: `@pithy-sh/payments` — three payment rails (Apple, Google, Stripe) resolving to one cross-rail entitlement, in the adopter's own Worker and D1. Buy Pro on iOS, be entitled on the web, with no hosted data plane holding the purchase history. The load-bearing distinction is that a product is not an entitlement: `pro_monthly` and `pro_annual`, across three stores' catalogs, grant one key — `pro` — and gating code names the key through core's `requireEntitlement("pro")`, never a SKU. The catalog lives in `pithy.config.ts` rather than in D1, because an entitlement mapping is policy and belongs in git; a new SKU costs a deploy, which is the correct trade. Every write converges on one idempotent projection keyed on `UNIQUE (rail, providerTransactionId)`, so a client submission, a provider webhook, and a reconciliation pass produce the identical row — a dropped client call costs nothing and a replayed webhook changes nothing, and a replayed transaction returns 200 with the existing purchase rather than an error. The projection is monotonic on the provider's own event time: providers do not guarantee delivery order, and last-write-wins would let a stale `expired` arriving after the `renewed` that superseded it silently revoke a paying subscriber. The rule cuts both ways, so a client submission is dated by the provider rather than by us whenever what it read is a snapshot instead of live state: a completed Stripe Checkout Session reads `paid` for ever, refund or no refund, and dating it now would let a buyer re-post the session id from her success URL and outrank the refund already recorded against that payment intent. `expired` and `never_paid` are likewise two different endings, and only one of them credits — a period we were paid for that has lapsed still fulfills its `grants` clause, while a purchase that terminated before any money cleared grants nothing and credits nothing, because there is no payment to claw back either. `in_grace` carries a date as well as a status, because grace only grants while `expiresAt` covers the retry window and the paid period has already ended by the time a store reports grace at all: Apple's window lives on the renewal info beside the transaction, so the Apple rail verifies that payload too and carries the later of the two dates — reading the transaction alone would record a billing retry and revoke the subscriber in the same commit. Every purchase carries its store environment, so a sandbox StoreKit transaction can never grant a real entitlement. Entitlements are read from a materialized D1 row per request — no KV cache, no token claims, so a revocation is immediate — and the row's `expiresAt` is rechecked on every read, because a subscription can lapse with no notification arriving; the stored flag is an optimization, the timestamp is the truth, and a read never writes. Webhook authenticity is genuinely verified on all three rails: Apple's JWS against its pinned public certificate chain — every link signed, every window checked, every certificate above the leaf required to be a certificate authority, and Apple's own marker extensions required on the leaf and its issuer, so a chain assembled out of a developer's own Apple-issued certificate is refused rather than believed; Google's Pub/Sub push OIDC token resolved by `kid` from Google's published keys and checked for audience, because Google signs every project's push tokens with the same keys and the audience is the only claim that makes one ours; Stripe's HMAC verified rather than compared, inside a timestamp tolerance that is the replay window. A cron Workflow re-verifies subscriptions the webhooks missed, audits the drift it finds, and fulfills what it repairs — because webhook-only systems rot silently, repeated drift means the webhook path is broken, and whoever discovers a billing period is the only one who can still pay for it. A refunded one-time Google purchase revokes its entitlement even though Play's voided-purchase notification names no product and its one-time lookup demands one: an order id is what a Play purchase is keyed by, so the stored row supplies the product the store would not. A period a renewal has replaced is settled once and counted apart from drift, since every rail answers about a subscription's current transaction whichever row it is asked about: comparing an ended period against its own successor always disagrees, and left as drift it would have made the webhook-health signal measure how long a catalog had been selling. Ledger fulfillment is opt-in per product and reached through a guarded optional import, with a ref derived from the purchase and the currency so double-crediting is prevented by a `UNIQUE` constraint rather than by careful handler code; clawback on a refunded consumable is opt-in too, and a failed clawback is a recorded, queryable `payments/clawback_failed` rather than an exception, because routing around the ledger's overdraft guard would mean a negative balance or a silent write-off. Manual grant and revoke ship default-denied behind a control-plane scope and are audited, since they are the only way an entitlement appears without money moving. A grant is held against the projection, so a support comp of a key the catalog also sells survives the user's next renewal instead of being quietly re-derived away; a revoke releases the hold, which keeps it from becoming a permanent block on a user who later pays. Ending a paid entitlement is a refund through the store, because that is the record the projection reads. A catalog edit is a write too: dropping a key from a product's `entitlements` would otherwise leave every holder of it entitled forever, so the projection clears every non-manual key a user holds that no current product grants, on that user's next purchase event. And the derivation stays inside D1's hundred-parameter cap whatever the catalog does — it names its candidate products once, as a CTE, and binds them as one JSON parameter `json_each` expands back into rows, because a statement over the cap shares the purchase write's batch and would mean no purchase touching that key could be recorded at all.
  
  The client surface is headless in the package — `useEntitlement`, `usePurchase`, `useSubscription`, `useCheckout`, over a framework-free fetch layer, with `react` as an optional peer and neither module exported from the package entrypoint — because a scaffolded paywall is written once and never rewritten, and store rules move under it. `@pithy-sh/ui-react` gains the paywall and subscription screens that render those hooks — the subscription screen reads each entitlement's `granted` before its date, because the server applies the expiry on every read and a refunded purchase comes back granted-false with nothing wrong with its timestamp, an entitlement route guard a route module opts into with one export, and the `virtual:pithy/payments` projection carrying only what a browser may know. The CLI adds payments to the capability catalog, offers its screens from `pithy ui add`, and gains `pithy payments provision` and `pithy payments reconcile` — the second doubling as the support tool for "my subscription isn't showing up". `pithy seed` writes the shared example cast three purchases, one per rail and one per product type. Setup is the genuinely hard part, so the package ships a numbered console walkthrough per rail. Licensed MIT.

- [#83](https://github.com/pithy-sh/pithy/pull/83) [`b84ec9e`](https://github.com/pithy-sh/pithy/commit/b84ec9ec2b785d4756067f6fdc8c4780bf978e1e) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy ui add react` scaffolds a React 19 front end into a Worker and wires it end to end — HMR against real bindings in dev, one origin in production, and passwordless sign-in already working when auth is composed. Every route Pithy provides now declares its params, query, and body on the route itself, validated by one mechanism.
  
  Two edges change what a caller sees. Free-form params — `userId`, invite `id`, room `code`, media and session ids, email tokens — are now shape-checked and can answer 400 where they previously reached a store. And a validator on the route line runs before the handler, so a request that is both malformed and unresolvable now returns 400 where it used to return the domain's 404.
  
  One more is a behavior change worth knowing about: a **repeated** query parameter is now a 400 on any validated query. `?window=a&window=b` previously resolved to one value silently; `@hono/zod-validator`'s `query` target hands the schema an array, which a scalar field rejects.
  
  Two more become correct rather than merely different. A body Hono cannot parse at all is now a 400 instead of a 500. And `turnstile()` reads the response token off a clone of the request, so a request that passes the humanity check still reaches the handler behind it — previously the gate consumed the body and only worked when it denied.

### Patch Changes

- [#254](https://github.com/pithy-sh/pithy/pull/254) [`9ff81a6`](https://github.com/pithy-sh/pithy/commit/9ff81a669637f966f2c616c0e7f565d633650729) Thanks [@kingmesal](https://github.com/kingmesal)! - A co-located route test is a test, not a route.
  
  `src/router.tsx` says its two globs ARE the route registration and must not be edited. They matched `**/*.tsx`, which matches `**/*.test.tsx` — so `home.test.tsx` beside `home.tsx`, the file every other convention in the kit tells an adopter to write, was registered as a route and bundled. Measured in `pithy-sh/dashboard`: a 283 kB Vitest chunk in `dist/client/`, loaded on every page. The suite was green, because running a test was never the problem. A test file carries fixtures, stub tokens, hardcoded ids and comments about how an endpoint fails, and all of it was being served to anyone who asked.
  
  Both globs now take an array and negate `*.test.tsx` and `*.spec.tsx` — the test runner's own names for its own files. Refusing a module with no `path` export would have stopped it *registering* and shipped it anyway; by the time that check runs the glob has already pulled the module into the graph, so the fix is the glob. `router.tsx` stays byte-identical in every template.
  
  The other half was quieter. The starter's node test project collected `apps/*/src/**/*.test.ts`, and a scaffolded front end is `.tsx` to the last file — so the same test ran nowhere, and `passWithNoTests` made that green. It collects `*.test.{ts,tsx}` now, with the Workers-runtime exclude widened beside it.
  
  Two gates, both proven against a planted file. `@pithy-sh/ui-react` runs a real `vite build` over the real `router.tsx` with a test planted beside a screen, and fails if any emitted asset mentions it. `@pithy-sh/cli` holds the starter's include against every extension the UI stub writes, rather than against a literal.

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

- [#295](https://github.com/pithy-sh/pithy/pull/295) [`d282ee9`](https://github.com/pithy-sh/pithy/commit/d282ee9088595979b7d830908ac0799ec6a148de) Thanks [@kingmesal](https://github.com/kingmesal)! - The scaffolded SPA router matches path parameters.
  
  `export const path = "/invitations/:token"` now routes, and the value arrives as a typed `params` prop: `ScreenProps<typeof path>` reads the names off the pattern, so `params.tokne` is a compile error and there is no second place to keep the names in step. Identifier-in-path is the ordinary shape for anything arriving by link — an invitation, a password reset, a shared record, an unsubscribe confirmation — and until now every adopter needing one either used a query string or forked a file the kit keeps changing underneath them. `pithy-sh/dashboard` shipped `/invitations?t=<token>`.
  
  Four rules, each decided rather than emergent. A static segment beats a dynamic one at the leftmost segment where two patterns differ in kind, by comparing patterns rather than by whichever glob reached a file first — the previous table was a `Map` keyed on the literal path, so there was no order to get wrong, and adding one silently would have been the wrong way to answer it. Values are decoded once, in the router, after the split, so `%2F` is a slash inside a value; a malformed encoding does not match at all, rather than reaching a screen as raw text or as an empty string. A parameter captures at least one character, so `/invitations/` is not a token. And a pattern matches a path with the same segment count: no wildcards, no optional segments, no nesting.
  
  `routes/pithy/otp.tsx` keeps its `?email=`, and now says why: that URL points at the code-entry screen, the address is a prefill rather than the resource, `/otp` with no email is a valid screen, and an address in a path is PII in every access log along the way.

- [`790ef16`](https://github.com/pithy-sh/pithy/commit/790ef163f5d549d19b04e05e81c244af29bb997a) Thanks [@kingmesal](https://github.com/kingmesal)! - The pricing screen stops racing its own quote, and says which prices are estimates.
  
  Four defects from the review of [#334](https://github.com/pithy-sh/pithy/issues/334) and [#335](https://github.com/pithy-sh/pithy/issues/335), on the one screen whose entire job is showing a correct price.
  
  **A superseded quote no longer wins by arriving late.** Two `PricePreview` calls can be in flight at once — an anonymous visitor's location resolves under the query, or a country picker moves — and `usePricePreview` rendered whichever answered last. It now renders whichever was asked last: every quote takes a ticket, and only the holder of the newest writes state. The superseded answer is *ignored*, not canceled — Paddle.js takes no `AbortSignal` and hands back a bare promise, so there is nothing to cancel. A superseded *refusal* is ignored the same way, which is what stops a dead request blanking a price the visitor is already reading. Driven with two real in-flight requests answering out of order, against recorded sandbox quotes for two countries.
  
  **An estimated quote looks estimated.** `priceSummary` returns `{ headline, note, estimated }` and the scaffolded screen rendered the first two. United States tax resolves below the country, so a country-only quote comes back at 0% and the card is charged more — Paddle answers `postalCode: ""` rather than an error, which is why the flag exists. The screen now renders *Estimated.* beside the figure. Show what you know, label it, recalculate at the billing address: an estimate that resolves at checkout is correct behavior, and the label was the half being dropped.
  
  **One mount opens one checkout, under `StrictMode`.** Which is the mode `pithy ui add react` scaffolds — `client.tsx` wraps the router in it — so every adopter developing against Paddle got two overlays per buy click. `usePaddleCheckout` remembers the transaction it opened rather than trusting its effect to run once, and remembers the last id rather than a flag, so a second attempt (a second transaction) still opens.
  
  **The anonymous visitor is offered the way in, by name.** The pricing screen is public, because a stranger has to be able to read a price; `POST /payments/checkout` is `requireAuth()`, so its only action is not. A stranger used to get a Buy button, a refusal, and a redirect away from what they were doing. They now get one sentence and a sign-in link in place of the button, before the click. The price stays on screen either way.
  
  `PricingScreen` is exported with props, the way `SubscriptionScreen` already was: which control a visitor is offered and whether a quote is labeled are *rendered* facts, and no assertion about source text reaches them. `useSignedIn` is exported from the scaffolded router so a public screen can ask the question without being guarded by it — through the same optional glob, so a payments-only scaffold with no `session.tsx` still compiles and renders.

- [`441cc56`](https://github.com/pithy-sh/pithy/commit/441cc56be62c067efc83b46ec93d78c0ef6e24c3) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy ui add --auth` now seeds the gate that catches the Turnstile action drifting, not just the widget it drifts in.
  
  The action label is one contract with two ends. `[#377](https://github.com/pithy-sh/pithy/issues/377)` made the projection the single statement of it and had `src/turnstile.tsx` render `turnstileConfig.action`, and it proved that with a test — in `packages/ui-react/src/`. So the corrected widget shipped to adopters and the gate stayed here. The template's whole risk is that it can be retyped, it is an adopter-owned file the kit only seeds, and the kit cannot stop the retyping. That is exactly why the gate has to travel with it.
  
  **The failure is invisible in every environment an adopter runs before production.** Cloudflare's always-pass test secret answers siteverify with no `action` field at all, and `[#374](https://github.com/pithy-sh/pithy/issues/374)` made the gate accept exactly that in dev and staging. A drift is caught first in production, where it refuses every sign-in with a 403 saying the challenge failed — pointing the reader at the sitekey, the secret and the widget, in that order, none of which is wrong. The adopter most likely to hit it was the one least equipped to recognize it.
  
  `templates/src/turnstile.test.tsx` mocks `src/pithy-config.tsx` with an action that is deliberately not a real one, renders the widget against a stubbed `window.turnstile.render`, and asserts it carried the canary. **It cannot pass against a literal** — asserting the real action would pass against the very bug it exists to catch — and it derives nothing from its subject: the expected value is invented in the test file and reachable from nowhere else. A sitekey canary beside it fails as loudly when a mock never took effect as when the widget ignored it, and one assertion refuses the canary degenerating onto a real action, because a gate nobody can neuter quietly is worth more than one that only usually works.
  
  It runs under the `vitest run` a scaffolded project already has. `// @vitest-environment happy-dom` in a docblock is the whole of its configuration — no Vite plugin, no alias, no kit package on the import path — because a gate that depends on the adopter's test configuration keeping a particular shape stops running the day they reshape it. `happy-dom` joins the React stub's dev dependencies to make that name resolve; the starter's node project already collects co-located `.tsx` tests but runs them in an environment with no `document`.
  
  The kit runs it too, from the template tree, exactly as an adopter will. A gate shipped and never executed here is the same silence one level up.
  
  `pithy ui add --auth` says the file is theirs and what it watches for, because a gate over a silence is worth nothing unnoticed.

- [`bd0f23c`](https://github.com/pithy-sh/pithy/commit/bd0f23cb5474cd1fadbe870f3cc3156cefa13782) Thanks [@kingmesal](https://github.com/kingmesal)! - A seeded file ships with the gate that notices when it breaks, and adding one without deciding is now red.
  
  > **Every seeded file whose invariant an adopter can break silently ships with the gate that notices.**
  
  `pithy ui add react --auth --payments` seeded eighteen files and no test at all, while ten gates over those same files sat in `packages/ui-react/src/` — each stated over the pristine template text, so every one went silent at the exact moment the files became the adopter's, which is the same moment they stopped being fixable from here. [#383](https://github.com/pithy-sh/pithy/issues/383), [#392](https://github.com/pithy-sh/pithy/issues/392), [#393](https://github.com/pithy-sh/pithy/issues/393) and [#394](https://github.com/pithy-sh/pithy/issues/394) each fixed one instance. This is the rule they were worked examples of, written where a template author meets it.
  
  `docs/CONVENTIONS.md` § *Seeded files* is the statement: the three properties a seeded gate must meet — the failure is silent, the expectation is a canary rather than the real value, and it is proven able to fail in a scaffolded project — plus the questions that decide whether to write one at all. `packages/ui-react/src/templates.ts` carries the short form, because adding a template means editing that file.
  
  **Three clauses the instances earned, and none of the three properties needed changing.**
  
  *Who can break it?* When the party that can is the kit rather than the adopter, the gate stays in the kit; `client-env.d.ts` is held that way, because a gate seeded into somebody's repository would go red about a contract they never moved.
  
  *Can the gate run where it would be seeded?* A wall you find by trying. The palette invariant lives in CSS text, and **Vitest stubs CSS modules to the empty string** — `?raw` and a raw glob both answer `""` under the plain `vitest run` an adopter has. A seeded gate would have swept an empty set and passed, which is worse than no gate because it reads as coverage. It is kept in `packages/ui-react/src/palette.test.ts`, and the ledger records the wall and what is lost.
  
  *Can you remove the invariant instead?* Gating is the second answer — and then seed the gate anyway, because a removal is itself an invariant and just as silently reversible by the next editor.
  
  `packages/ui-react/src/seededGates.test.ts` carries the ledger: every seeded file, and one of three answers — the gate seeded beside it, the gate the kit kept and why it could not travel, or no gate and why none is owed. A path added to `TEMPLATE_GROUPS` is red until that line exists. It is a forcing function, not a detector, and it says so: nothing static can tell whether a file *has* an invariant. What it can do is refuse to let the answer rot, and check the one property that mechanises.
  
  **`--danger` was a real half-set, shipped.** `pithy-screens.css` read it, `docs/UI.md` and both stylesheets' docblocks named it one of the seven, and `styles.css` declared it nowhere — so Pithy's error red sat on the adopter's background. Fixed, in both color schemes, and `palette.test.ts` now derives both sides from the files rather than listing either.
  
  `CHECKOUT_FRAME` is one statement in `src/payments.tsx` rather than a copy in each screen that sells. `.pithy-checkout` is an adopter hook with no rule anywhere on purpose, and that is now written down rather than merely true.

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

- [`1131567`](https://github.com/pithy-sh/pithy/commit/1131567f6a1074d65ecf4bc0129dfe2c4287d0cf) Thanks [@kingmesal](https://github.com/kingmesal)! - `client-env.d.ts` is generated from the four declared client projections, so there is one statement of the shape and nothing to keep in step.
  
  `templates/client-env.d.ts` — the ambient declaration `pithy ui add react` copies into an adopter's Worker — was 144 lines written by hand, three packages away from the `client:` projections that produce the values it describes. [#392](https://github.com/pithy-sh/pithy/issues/392) could not generate it: `Capability.client` was typed `(context) => ClientProjection`, so the only source in reach was one sample's *values*, and a type inferred from a value collapses every union and loses every doc comment. It shipped a `tsc`-based gate instead. [#395](https://github.com/pithy-sh/pithy/issues/395) annotated the four projections and then measured whether generation had become faithful — mutual assignability, both directions, all four modules — and found one error, one direction, one field.
  
  `@pithy-sh/vite`'s `src/clientEnvDeclaration.ts` now emits the file from `AuthClientProjection`, `PaymentsClientProjection`, `SupportClientProjection` and `TurnstileClientProjection`, at kit build time, and the artifact is committed. The declared type's own source text is copied rather than re-printed from a resolved type, because the doc comments are half of what the file is worth — the sentence telling a screen author to render `action` and never retype it now reaches the adopter with the field.
  
  **One type changed, and it is the field [#395](https://github.com/pithy-sh/pithy/issues/395) measured.** `paddle.checkout` was `string` and is now `"overlay" | "inline" | "hosted"` — the declared union, which is what the capability has always projected. A screen that switches on it to decide whether to render a checkout container gets exhaustiveness. Every other difference in the emitted file is a doc comment that was not there before, or a one-line object type that is multi-line now because it carries them.
  
  Three things are written as fixed text rather than derived, because they are policy and not shape: the `/// <reference types="vite/client" />` preamble, the prose explaining why each default export is a union, and `export const enabled: boolean` as the **only** named export — a named import of any other key must fail the build on the absent-capability case, and deriving the named exports from a projection's keys would take that refusal away.
  
  **No adopter build step.** The kit generates and commits; `pithy ui add react` still writes one static `.d.ts` and a scaffolded project typechecks with nothing new to run.
  
  **[#392](https://github.com/pithy-sh/pithy/issues/392)'s gate is retired, in its own commit and after it was shown green against the emitted file.** It spawned a compiler to hold two statements of the shape together; there is one now, so there is nothing to hold. What replaces it is smaller and different in kind: that the committed artifact is the current emit, and that the emit follows its input — proven by planting projections this repository does not contain. The declaration is still compiled, in `@pithy-sh/ui-react`'s templates program, alongside the screens that read through it.

- [`47e40ff`](https://github.com/pithy-sh/pithy/commit/47e40ff274e03100da64b87f5af190bf3025f2e4) Thanks [@kingmesal](https://github.com/kingmesal)! - Three contracts a scaffolded front end used to freeze in silence.
  
  **`/health` is one statement.** It was written in four places — `createBackend` mounted it, the route allowlist seeded it, `pithy deploy`'s probe appended it, and the bare home screen fetched it — and nothing compared any pair. That screen is the only one a project with no auth composed gets, and its whole content is the request: a rename in the kit rendered *"The worker says: unknown."* with a 200, no error, and nothing in a log. `HEALTH_PATH` in `@pithy-sh/core/src/worker/health` is now the one statement all four read. It imports nothing, so the client bundle can hold it without a server runtime.
  
  **The paths frozen at scaffold are checked by resolving them.** `vite.config.ts`'s `persistState` depth, both tsconfigs' `tsBuildInfoFile`, and `tsconfig.client.json`'s `include` are all relative to `apps/<worker>/`, and every one of them reads identically whether it is right or wrong. A wrong depth gives two Workers separate copies of one database. A narrowed `include` makes `tsc -b` exit 0 over a program holding no screens — the client's whole typecheck, gone, with no change in output. The gates live in the scaffolder's suite now, where a real project exists to resolve against, and each was proven red by planting the defect in one.
  
  **The unstyled report can fail a run, and runs again.** It checked whether Pithy's screens render styled, then printed once at `pithy ui add` and never asked again — while `styles.css` is the adopter's, so the ordinary way a screen loses its rules is an edit a week later. `pithy ui sync` re-runs it and `--check` exits 1 on a finding, alongside the shadowed-route check it already made. It reads every `.css` under `src/` rather than the paths a run planned, so a rule in a stylesheet Pithy never wrote counts. `docs/UI.md` says when it runs, what fails, and the one blind spot it keeps: a `className` given a bare identifier is not read.

- [`31a7620`](https://github.com/pithy-sh/pithy/commit/31a7620a6bc5a05d43a4ec00cb4395af28fff0a5) Thanks [@kingmesal](https://github.com/kingmesal)! - The kit writes American English, and an email job is `canceled`.
  
  **One line here is a break, and it is the `@pithy-sh/email` job status.** `EmailJobStatus` spelled its final state `cancelled`; it is `canceled` now. That string is not internal — it is a column value in `pithy_email_jobs`, the `status` field of every job the control-plane routes return, the `?status=` filter on `GET /email/jobs`, and the `status` of the `SendOutcome` a send resolves to. **If your code compares `status === "cancelled"`, or filters a job listing on it, that comparison is now always false and you must update it.** Nothing warns you: it is a string against a string, so it fails quietly by matching nothing rather than by throwing. Grep your repository for the seven-letter spelling before you take this minor.
  
  **There is no migration, and that is a fact about this moment rather than a shortcut.** `0001_init.ts` declares the column as `.addColumn("status", "text", (c) => c.notNull())` — bare text, no CHECK, no enum — so the value set lives only in Zod and the database has nothing to alter. And no database anywhere holds a row spelling it the old way: every package is `0.0.0`, `npm view @pithy-sh/email version` still 404s, and `0001_init` *is* the schema under CONTRIBUTING.md's pre-publish rule. Both halves were re-checked before the value moved. **Once a version is cut this inverts** — a status value that has been written somewhere real is history, and changing it then costs a migration plus a compatibility window for the rows already carrying it.
  
  **The two capabilities stopped spelling one concept two ways, and they got there from opposite directions.** `@pithy-sh/payments` already had `canceled` in `PurchaseStatus`, and it keeps it because it is *Paddle's* wire value — rewriting a vendor's own string would be inventing a translation layer over somebody else's API. `@pithy-sh/email`'s was the kit's own vocabulary: nobody else names those states, so the spelling was ours to pick and we picked the one the rest of the prose uses. Two arguments, one spelling. The reason is written above the enum in `email/src/data/enums.ts` so the next reader finds the decision instead of re-deriving it.
  
  **Every other package here changes prose only, and no runtime behavior moves in any of them.** Comments, doc comments, test names, Zod `.describe()` text, `docs/`, each package's own `README.md` and `docs/`, and the `templates/` starter that `pithy init` vendors — en-GB spellings became en-US throughout. The package READMEs matter more than their line count suggests: sixteen of the eighteen manifests declare no `files`, so a README ships in the tarball and is the most-read prose here. Bytes do move in these tarballs, because `src` packs whole and a `.describe()` string is runtime data an adopter can read; nothing an import reaches behaves differently. Twenty of the twenty-one packages carried at least one. `@pithy-sh/multiplayer` carried none and takes no bump.
  
  **A sweep like this is mostly a list of words it must not touch, and that list is the work.** Several near-neighbors are already correct American English and were left alone: `cancellation`, `fulfilled` / `fulfilling` / `fulfillment`, and `enrolled` / `enrolling` all keep their spelling, and only the exact words `fulfil` and `enrol` moved. `programme` was read one instance at a time rather than replaced, because it is right in both dialects when it means a broadcast and wrong when it means a scheme. Two third-party wire values that look exactly like the thing being fixed stay as they are: Lemon Squeezy sends `cancelled` and `payments/src/rails/lemonSqueezy/objects.ts` still maps `case "cancelled": return "canceled";`, which is the boundary doing its job, and Cloudflare's own build outcome in `@pithy-sh/cloudflare` is `cancelled` because that is what the API returns.
  
  **A census keeps it true.** The rule is *the words this project writes are American*, and it is now a test over committed source rather than a thing whoever greps next has to remember. It was watched failing on a planted spelling before it was trusted, and it is proven not to flag a wire value, a generated vendor notice, or a quoted third-party string — by planting one of each. The exceptions are named with their reasons beside them, which is the part a word list alone could never carry.

- [`280c41c`](https://github.com/pithy-sh/pithy/commit/280c41cf562a43d0ec3b84b904b18b3c8b816e9a) Thanks [@kingmesal](https://github.com/kingmesal)! - `useNegotiatedLocale` takes the object a browser actually holds.
  
  It took `I18nConfig` — the **server-side** config, carrying the catalogs, the cookie name and the server resolver chain. A browser holds `virtual:pithy/i18n`'s projection, which has none of those, and whose `browserResolvers` is `string[]` rather than the resolver enum. `packages/i18n/README.md` showed the projection being passed anyway, and that line did not typecheck.
  
  It takes `I18nClientProjection` now, which is what the hook already read: `queryParam`, `storageKey`, `browserResolvers`, `supportedLocales`, `exceptions`, `defaultLocale`. Nothing is lost — `messages` was always an option rather than read off the config — and the five lines every adopter wrote to widen one into the other are gone.
  
  `{ enabled: false }` is a real branch rather than a cast: a project that never composed `i18n` renders the English it was scaffolded with, which is what makes the capability optional.
  
  **This changes an exported signature.** `resolveBrowserLocale`, `resolveChain` and `readBrowserSignals` move with it. Nothing is published yet, so this lands as a minor rather than a major; the day a version is cut, a change of this shape is a breaking one.

- [`0966b3f`](https://github.com/pithy-sh/pithy/commit/0966b3f01426857b2024662f6e5f98aac4336411) Thanks [@kingmesal](https://github.com/kingmesal)! - A scaffolded project resolves one React.
  
  Nothing under `@pithy-sh/*` is published, so a kit is consumed from a sibling checkout by symlink — and Vite resolves a symlinked package from its realpath, so a kit package importing `react` gets the *kit checkout's* copy. Two copies of React is `invalid hook call` on every kit component the project mounts, and the stack blames the component rather than the resolution.
  
  Two files ship the fix, and they need different mechanisms. The Worker's `vite.config.ts` gets `resolve.dedupe`, which works there because that config's root is the Worker directory, where React is installed. The project's `vitest.config.ts` gets an explicit alias, because `dedupe` resolves from the config's root — the repository root, which in a `pithy init` layout has no React at all. It finds nothing, changes nothing, and says nothing about it, which is the failure that is worst to debug.
  
  Two alias rules per package, an exact one and a prefixed one, or `react-dom` is rewritten through the `react` entry.
  
  A project scaffolded before this gets neither half from a re-run — `pithy init` does not run twice, and `pithy ui add` never overwrites an existing `vite.config.ts`. `docs/UI.md` § One React says which half you are missing and what to paste.
  
  It is not a workaround for the symlink. It is what every linked-package setup needs, and it costs nothing once the kit is published.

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
