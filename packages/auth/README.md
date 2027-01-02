# @pithy-sh/auth

Passwordless auth for Cloudflare. Magic link, email OTP, Google, Apple, Facebook, GitHub, Microsoft. Mobile and web, both first-class. Built on Better Auth. No email and password, ever.

This capability fills core's identity seams. It mints and rotates sessions, whose token is the bearer credential, issues short-lived JWTs for services outside the Worker, registers devices, and validates every request — so other capabilities just call `requireAuth()`.

```sh
pithy add auth
```

**Documentation: [pithy.sh/docs/capabilities/auth](https://pithy.sh/docs/capabilities/auth).** Overview, adding it, using it, and the reference: the token model, sessions and devices, JWKS.

_Everything else is on the site. `pithy.sh/docs` is canonical — new prose goes there, not here._

## The client surface

Better Auth builds a client from its **own** plugin list. The server's type never crosses into a browser bundle, so composing `organization()` on the server is half of it — add `organizationClient()` beside it and `authClient.organization` is fully typed, with no cast:

```ts
import { createAuthClient } from "better-auth/client";
import { emailOTPClient, magicLinkClient, organizationClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  baseURL: "https://api.example.com",
  basePath: "/auth",
  plugins: [magicLinkClient(), emailOTPClient(), organizationClient()],
});
```

The kit's own sign-in plugins have client halves too, and they go in the same list — nothing about the client is inherited from the server.

The one thing that does need the server's type is `inferAdditionalFields`, which teaches the client about extra user and session fields. `AuthInstance` is parameterized in the plugin tuple for exactly that:

```ts
import type { AuthInstance } from "@pithy-sh/auth/src/instance/auth";
import type { organization } from "better-auth/plugins/organization";

type AppAuth = AuthInstance<[ReturnType<typeof organization>]>;
// …then `inferAdditionalFields<AppAuth>()` in the plugins list above.
```

**A native app takes the kit's own client, with an `origin`.** `src/client/api.ts` calls the Worker by rooted path on the page's own origin, with its httpOnly cookie, until an `origin` is set: then every request goes to that origin, sends no cookie, and carries the credential the handed-in `fetch` adds. `createBearerSession` in `src/client/bearer.ts` builds that fetch. The credential is the raw session token a sign-in answers with, held in memory and persisted through a secure store (`expo-secure-store`'s Keychain or Keystore), and sent as `Authorization: Bearer` to the Worker's origin and nowhere else. It rotates through `POST /auth/token/rotate` before it expires, one rotation in flight at a time, and the successor is stored before anything uses it. Another capability's client takes the session's `fetch` as its own. A redirect sign-in comes back with a one-time code rather than a cookie, and `src/client/handoff.ts` holds the helpers that trade it: `createHandoffVerifier`, `handoffCallbackURL`, `nativeSignInStartURL`, `handoffCode` and `exchangeHandoff` ([`docs/apple-signin.md`](docs/apple-signin.md) §6). `pithy ui add react-native` scaffolds an app wired to all three.

**This section stays here.** `src/http/routes.ts` and `src/client/api.ts` both explain a design decision by pointing a reader at it by name — the flat response shape is read rather than rewritten precisely because `createAuthClient` is a first-class surface, and that argument is only checkable against the client this documents.

## Provider sign-in is identity-based, by design

Pressing a provider button while signed out is not a claim on an address. It is a claim on an identity. Four outcomes, and they are the whole of it:

| # | Situation | Outcome |
|---|---|---|
| 1 | The provider identity is already attached to an account | Signs in |
| 2 | Not attached, and the provider's **verified** address matches an account | Links and signs in |
| 3 | Not attached, address unverified at the provider, an account exists there | Refused |
| 4 | Not attached, no account at that address | Refused |

**Rows 3 and 4 answer identically**, and that is a security property rather than a rough edge. They differ only in whether an account exists at an address the caller chose, and telling a stranger which one they hit is an account-enumeration oracle: one provider account, none on the target, unlimited queries. The decision is made in `src/instance/providerSignInGate.ts`, before Better Auth branches, so the two codes that used to answer it are never produced. The true reason goes to the audit trail, where an operator can read it and a browser cannot.

So: **do not "improve" this by matching more addresses, and do not make the refusal more helpful.** An address is not a credential — a provider hands over whatever primary happens to be set, chosen years ago for unrelated reasons — and every sentence that separates "you have no account here" from "you have one and this provider is not attached to it" is the oracle back. The remedy for a refused sign-in is the same either way: sign in with a magic link, then connect the provider from the account. Linking from inside the account is a different flow with both sides already proven, and it may attach a provider whose address differs from the account's. It may not attach one whose address that provider never verified: outside the trusted providers, Better Auth refuses the link. For Microsoft an address that matches the account's counts as verified, so only a different, unverified one is refused.

**Microsoft reaches row 3 more than any other provider, on purpose.** Entra ID cannot vouch for an email it did not verify: its `email` is a directory attribute a tenant admin sets to anything. So a Microsoft address is verified only by the `xms_edov` claim, the personal-accounts tenant, or — connecting from inside the account — matching the address the account already holds. `src/instance/microsoftEmail.ts` is the rule and `docs/microsoft-oauth.md` is the setup.

## A signed-in caller for an app route

`requireAuth()` is the gate for your own routes too. Stack it after `describeRoute`, and the handler after it reads `c.var.auth` with no null check:

```ts
import { requireAuth } from "@pithy-sh/auth/src/http/middleware";
import { describeRoute } from "@pithy-sh/core/src/http/routeSpec";

app.get(
  "/notes",
  describeRoute({ summary: "List your notes.", verification: ["bearer", "session"], responses: { 200: Notes } }),
  requireAuth(),
  async (c) => c.json({ notes: await notesOf(c.var.auth.userId) }),
);
```

No valid session or bearer token is 401 `auth/invalid_token`. A suspended or deleted account is 403 `auth/account_suspended` or `auth/account_deleted`. The narrowing reaches the handlers chained after the guard on the same route; a separate `app.use(path, requireAuth())` statement refuses the same requests and narrows nothing, since a type does not carry from one statement to the next. Hono's context does not widen back to `Context<PithyHonoEnv>`, so a function that takes the handler's context types it `Context<PithyHonoEnv & SignedInEnv>`; a route that must hand `c` to one taking `Context<PithyHonoEnv>` stacks `requireAuthUnnarrowed()`, the same check with no narrowing.

**Test it signed in.** `signInTestUser` from `@pithy-sh/auth/src/test-utils/signIn` signs a user in inside the Workers pool and hands back the headers. The session is a real row Better Auth wrote, so the route sees what a deployed Worker would. Pass the address of a user your seed wrote to sign in as them, or a new one to create a user, and the secret your test seeded as `auth-session-secret`:

```ts
import { env } from "cloudflare:test";
import { signInTestUser } from "@pithy-sh/auth/src/test-utils/signIn";

test("a signed-in caller lists their notes", async () => {
  const ada = await signInTestUser(env.DB, { email: "ada@example.com", secret: SESSION_SECRET });
  const res = await app.request("/notes", { headers: ada.headers }, env);
  expect(res.status).toBe(200);
});
```

`headers` carries the session token as `Authorization: Bearer`, the way a phone sends it. `cookie` is the same session as a browser holds it. One session, two shapes, no second token. The cookie's name follows the origin, so if your test composes `auth()` on an `https` `baseURL`, pass the same `baseURL` and the cookie comes back as `__Secure-better-auth.session_token`, the only name that Worker reads.

## Email sign-in methods

Magic link and email OTP are both on by default. `methods` turns either off, and an email method that is off is not composed at all: its routes answer 404, its paths leave the OpenAPI document, and no mail is sent for it. Hiding a form only hides a form.

```ts
import { auth } from "@pithy-sh/auth/src/capability";
import { compositionEnvironment } from "@pithy-sh/core/src/env/ambient";

// Apple and Google only, with email in dev so an emulator can sign in before the OAuth clients exist.
const dev = compositionEnvironment() === "dev";

auth({
  baseURL: "https://api.example.com",
  apple: { enabled: true },
  google: { enabled: true },
  methods: { magicLink: dev, emailOtp: dev },
});
```

`compositionEnvironment()` reads the `ENVIRONMENT` var `pithy init` stamps into each environment of the Worker's `wrangler.jsonc`, and answers `undefined` where none was stamped, so the branch above leaves email off anywhere it was not told `dev`.

The client projection carries `methods`, and the scaffolded screens read it: a link where one is composed, a code where only that is, and no email form with neither. A phone with no universal link takes the code, since the Worker never hands a magic link to a custom scheme. Each environment's projection is taken from the config as evaluated for that environment: `@pithy-sh/vite` evaluates it with `ENVIRONMENT` set to the bundle's environment, and `pithy ui add` and `pithy ui sync` evaluate it once per environment before writing an Expo app's generated config, so a dev-only branch shows the email form in dev alone.

Three consequences of switching email off:

- With neither method, a provider is the only way in, so Better Auth's refusal to unlink a person's last provider stands. With either, every account can reach its own address, and unlinking every provider is allowed.
- A Microsoft work or school address Entra ID did not verify is verified by magic link before it links. With `magicLink: false` it cannot link.
- The remedy for a refused provider sign-in is to sign in by email and connect the provider from the account. Without email, that remedy is gone; set `allowSignUp` on the providers you offer.

`magic-link` and `email-otp` stay reserved either way: `plugins: [magicLink()]` is refused even with `methods.magicLink` false. So is `anonymous()`, guests on or off.

`methods` has a third switch, `guest`, off by default: [Guest accounts](#guest-accounts).

## Guest accounts

`methods: { guest: true }` lets an app open an account with no email on first launch. It is off by default, and off it answers 404. The guest is a real account with a user id and a session. Adding an email keeps the id, or signs the device in to the account that already has that email, runs your `mergeGuest` hook so you can move what the guest had, and deletes the guest softly. The kit moves no data itself.

Guest sign-in is always gated: a native app attests, and a web page solves Turnstile when it is composed. `pithy doctor` warns when production offers guests with neither. A guest whose session is lost cannot be recovered. A suspended guest keeps its session, refused, and comes back with it when the suspension ends. [`docs/guest-accounts.md`](docs/guest-accounts.md) has the routes, changing phones, the hook, the limits, and the way over from Better Auth's `anonymous()` plugin.

## A recent sign-in for an app route

`requireRecentSignIn({ maxAgeSeconds, purpose })` gates one app route on a sign-in within the window it names: revealing a stored secret, changing who can see something. It stacks after the route's own gates. A session signed in longer ago is refused with 403 `auth/recent_sign_in_required`, the same code on every gated route, and the refusal is recorded as `auth/recent_sign_in_refused` with your `purpose`. A bearer session and a cookie session are judged alike, and the remedy is the same for both: sign in again, then retry. Rotating a token never passes, because a rotation keeps the original sign-in time. [`docs/recent-sign-in.md`](docs/recent-sign-in.md) says when to use the gate and how a web and a phone client handle the refusal.

## Public handles

`auth({ handles: true })` gives each player a unique public handle, the name other players see beside a score. It is off by default, and with it off nothing changes: no table, no migration, no route. On, it adds two migrations (`pithy_auth_handles` and `pithy_auth_handle_holds`, then `pithy_auth_handle_blocks`), three routes for players, four for an operator, and fills core's `PublicIdentity` seam, `c.var.publicIdentity`, which resolves a batch of user ids to handles in one call. A capability reads handles through that seam, never through auth: `@pithy-sh/leaderboard` returns them beside each entry with `include=handle`.

A handle is 3 to 20 characters: ASCII letters, digits, `_` and `-`, starting with a letter or a digit. A handle outside the length is `auth/handle_length`, with `params.minLength` and `params.maxLength`; a character outside the rule is `auth/handle_charset`. It is unique after folding case and the ASCII look-alikes (`0` as `o`; `1`, `l` and `i` as one; `rn` and `m` as one; `vv` and `w` as one, wherever they fall, so `vw`, `wv` and `vvv` are one handle), so `Bob` and `b0b` cannot both be held, and a taken one is `auth/handle_taken` (409). The folded form is what the unique index holds; the handle as typed is what everyone sees.

Every write is checked by the text moderator, `c.var.moderator`, as a `handle` ([`docs/MODERATION.md`](../../docs/MODERATION.md)). `reject` is `auth/handle_rejected`, with the moderator's reason in `params.reason`. `review` leaves the handle as it was and answers `auth/handle_in_review`, so a client can ask for another.

The first set is free. After it, a handle changes at most once per cooldown, 24 hours by default; a change inside it is `auth/handle_cooldown` (409), with `params.changeableAt`. A handle given up by a change is held for the cooldown: its previous owner can take it back inside the hold, at any time, and nobody else can claim it. An operator's reset is the one exception, [below](#reset-an-abusive-handle). A take-back undoes the change and nothing more: the handle it gives up is held for nobody until the hold it took back would have ended, so it cannot be taken back in turn, and switching back and forth is `auth/handle_taken`. A handle freed by an account's erasure is held for the same window with no owner; the hold keeps only the folded handle and its expiry.

| Route | Verification | What it does |
| --- | --- | --- |
| `GET /auth/handle` | bearer, session | The caller's handle, or null, and `changeableAt`. |
| `PUT /auth/handle { handle }` | bearer, session | Set the caller's handle. CSRF-guarded on a cookie. |
| `POST /auth/handles/lookup { handle }` | public | Whether a handle is taken, folded as uniqueness folds it: on a hit, the handle as its owner shows it and `held: false`, or the handle as asked and `held: true` when it is held with nobody showing it; 404 `core/not_found` on a miss; never a user id. 30 per minute per client address. |

The lookup is a `POST` because a handle is something a person typed, and a URL is written to every log between the client and the Worker. Its rate limit is its own Workers Rate Limiting binding, `ROUTE_RATE_LIMIT_30_PER_60S`: run `pithy worker sync` after turning handles on, or the Worker refuses auth's routes naming the missing binding.

Configure the range and the cooldown with `handles: { minLength, maxLength, cooldownHours }`; `minLength` must not exceed `maxLength`, and neither may exceed 32. The account export carries the handle, when it was set and last changed, and the handles held for the account. The purge erases the handle and turns every hold the account had into an ownerless one, so no row names the person after it. Once the migrations have run, keep `handles` on: `pithy migrate` refuses a migration set that no longer names one it applied.

**Upgrading with `handles` already on?** Run `pithy migrate --env <env>` before you deploy this version. It adds `pithy_auth_handle_blocks` (`0014_handle_blocks`), which the new code reads. `pithy deploy` counts pending migrations and never runs them. Until the table exists, setting a handle fails, and so do looking up one nobody shows, a reset, and auth's part of an account export.

### Reset an abusive handle

The moderator checks a handle when it is set. One that slips through stays until an operator acts on it. These routes are on the control plane, so they answer a signed management credential and never an app session. A new dashboard connection holds `auth:users:read` by default and never `auth:handles:moderate`, because that one writes: grant it by name, or with `--scope all`. A connection you already have needs it added the same way, with [`pithy dashboard connect --update`](../../docs/commands/dashboard.md) and every scope it should hold.

| Route | Scope | What it does |
| --- | --- | --- |
| `POST /auth/admin/handles/lookup { handle }` | `auth:users:read` | Find the user who shows a handle, folded as uniqueness folds it. 404 `core/not_found` when nobody does. |
| `POST /auth/admin/users/:userId/handle/reset { handle, reason }` | `auth:handles:moderate` | Give the user a random handle and block the old one. |
| `GET /auth/admin/handles/blocks` | `auth:users:read` | The blocked handles, newest first, each with its reason. Paged with `cursor` and `limit`. |
| `POST /auth/admin/handles/unblock { handle, reason }` | `auth:handles:moderate` | Free a blocked handle. `outcome` is `unchanged` when it was not blocked. |

**The reset** replaces the handle with a random one, such as `player-4821`. Nobody types a name. Where `maxLength` leaves no room for that, it is random letters and digits. The body names the handle being reset, exactly as the user shows it: one they have changed since is `auth/handle_changed` (409), and a user with no handle is `auth/handle_not_set` (409). The new handle, the block and its reason are one transaction, so a refused reset changes nothing. `auth/handle_none_free` (409) means no random handle was free, which only a very short `maxLength` can reach.

**The block** covers the old handle and every handle that folds to the same form. Setting one is `auth/handle_taken` for everyone, its previous owner included, and `POST /auth/handles/lookup` answers it as held. It lasts until an operator unblocks it. It holds no user id, so it stays when the account is purged, and so does its reason: leave the person's name out of it. Unblocking gives the handle back to nobody. Anyone can take it.

**What the player sees.** Their handle is the random one everywhere, from the next `GET /auth/handle`. Any cooldown is cleared, so they can choose again at once; the change after that waits out the cooldown. A handle they gave up before the reset, and still hold, is theirs to take back as that one free change. If they choose another instead, they lose it: it stays held, for nobody, until its hold ends. The kit does not tell them why. Your app can, when the handle it reads is not the one it knew.

`GET /auth/admin/users/:userId` carries the user's `handle`, null when they have none. A reset writes `auth/admin_handle_reset` to the audit trail with the operator, the reason and the user id, and an unblock writes `auth/admin_handle_unblocked` with the operator and the reason, and the handle when one was unblocked. A call to either that is refused after the scope check is recorded as `denied`, with its code. The reads are on the trail too: a lookup as `auth/admin_users_listed`, never with the handle, and the block list as `auth/admin_handle_blocks_listed`.

## Account lifecycle

An account can be suspended or deleted, and the kit refuses it at every door. An operator suspends and reinstates one through `POST /auth/admin/users/:userId/suspend` and `/reinstate`, under `auth:users:suspend`, with a reason the trail keeps. Suspending ends the account's sessions, except a guest's. They delete one through `DELETE /auth/admin/users/:userId` — soft by default, restorable through `POST …/restore` until the purge window closes, or `mode: "hard"` to purge now — under `auth:users:delete`, and export everything the kit holds about one person through `POST …/export` with the reason in the body, under `auth:users:export`. A person deletes their own account with `DELETE /auth/account { confirm: true }`, which is what the App Store and Google Play require of an app with accounts. A purge Workflow, hosted by your own Worker, erases a deleted account from every capability that holds it, one step per capability, or per named step when a capability splits its purge; the four that keep a person's rows — payments, email, audit and the control plane's legal holds — say why, and the export says it with them. A legal hold on the account stops its purge until it is released, and when the Worker's `retention` block declares class ages, the daily pass soft-deletes an account inactive past them through this same lifecycle. Auth's own routes, sign-in and token refresh answer `auth/account_suspended` or `auth/account_deleted` (403); another capability's `requireAuth()` answers 401, and the client's next refresh gets the code. The admin user reads say where each account stands — `state`, `suspendedUntil` and `purgeAfter` — read the way enforcement reads them. [`docs/account-lifecycle.md`](docs/account-lifecycle.md) has the two states, the record, the scopes, the routes, the purge and the Workflow classes to export for it, the mail, the hooks, the screens, and the purge contribution a capability declares for its own rows.

**Every purge can be proved.** The purge records an audit event per step and on completion, and names the step it stopped at when it gives up. `GET /control-plane/erasure/user/:userId`, under `erasure:read`, attests one account's erasure from that record: when it was deleted, by which kind of actor and why, soft or hard, each step erased or kept with its reason, the purge's state, and the audit event behind each step by id and chain position. `GET /control-plane/erasure?since&until` counts every purge in a period and names each failed or overdue one. Nothing about the person crosses but the id. [`docs/CONTROL-PLANE.md` §12](../../docs/CONTROL-PLANE.md#erasure) has the shape.

## Native app attestation

A native app has no Turnstile widget, so auth's gated routes take an Apple App Attest or Google Play Integrity attestation in its place. Those are the sign-in email sends, guest sign-in, the code a guest asks for to add an email, and any `POST` route of a plugin you compose that you name in `attestation.routes`. **Either passes**: a request carrying an attestation in the `x-pithy-attestation` header is judged by attestation alone, and a failure is final; a request without one goes to Turnstile when turnstile is composed, and is refused with `auth/attestation_missing` when it is not and the environment has a block. Configure it per environment on `auth({ attestation: { environments: { prod: { mode: "enforce", ios: [{ teamId, bundleId }], android: [{ packageName }] } } } })`. The app asks `POST /auth/attestation/challenge` for a single-use challenge and attests over SHA-256 of the challenge followed by the request body. An iOS app registers each App Attest key once at `POST /auth/attestation/ios/keys`; auth checks Apple's certificate chain against the pinned App Attestation root, stores the key, and from then on verifies each assertion's signature and requires its counter to rise. An environment set to `test` also accepts the documented test assertion, `pithy-test-attestation`, so simulators, emulators and CI get through; a Worker accepts it only where its `ENVIRONMENT` is `dev`, `staging` or `feature`, whatever the config says, `pithy doctor` reports a production environment set to `test`, and `pithy deploy` refuses one. An Android app sends a Play Integrity token whose `requestHash` is the unpadded base64url of that digest; the Worker decodes it through Google with the service account stored as `auth-play-integrity-service-account`, and requires the package, `PLAY_RECOGNIZED`, `MEETS_DEVICE_INTEGRITY` and a fresh timestamp. A refusal is `auth/attestation_missing` (400), `auth/attestation_failed` (403: a stale, reused or unknown challenge, an App Attest key that does not register, or an assertion or verdict that does not verify) or `auth/attestation_config` (500: the server cannot judge it, including a missing service account or Google refusing it), each with the reason in `detail`. No new dependency: verification runs on WebCrypto. The client in `src/client/attestation` registers an iOS key and asserts with it, requests a Play Integrity token on Android, and takes the platform as an injected adapter, so `@expo/app-integrity` is the app's dependency and never this package's. [`docs/attestation.md`](docs/attestation.md) has the gated routes, the config, where to find the Team ID, bundle id and package name, how to create and link the service account, the wire format, the client, test mode and the codes.

## Verification ledger

Every sign-in link and code auth sends is recorded in `pithy_auth_verification_outcomes`: its type (`magic_link` or `otp`), the verification row that carries it, the account it signs in to, the `pithy_email_jobs` id of the mail that carried it, and when it was issued, expires and was used. Never the token, never the address. Better Auth deletes a verification on its first use, so without this a used link leaves nothing behind and an unused one looks like one still waiting. A sign-up has no account when its link is sent: its row joins to its mail by the job id, and gains the account when the link is used. The row is written when the email seam answers, so a withheld mail is recorded with its suppressed job and a failed one with none, and it is stamped when the link or code creates a session. A wrong code moves the row with it, so the right one entered next still stamps it. A management client reads it through `GET /auth/admin/verifications`, under `auth:verifications:read`: over `since`/`until` (the last 30 days by default), the counts by type of issued, used, expired unused and still pending, and the rows, newest first and paged, narrowed by `type` or `state` if asked. Join `emailJobId` to `email:jobs:read` and `email:suppressions:read` to see which sign-ins failed because the mail did not land. The purge erases an account's rows with the rest of it, and the export carries them.

## Agents: `mcp({ floor })`

`mcp` ships in this package beside `auth`, and lets your users' agents use your app as them. Composing it mounts an MCP endpoint at `POST /mcp` with the discovery an MCP client starts from, and composes an OAuth 2.1 authorization server into the auth instance: an agent identifies itself by the URL of a Client ID Metadata Document it publishes, or registers itself dynamically if it predates those, its user signs in and approves on your own consent screen, and the token it gets is bound to that endpoint and that user. A route is a tool only when its `describeRoute({ operation, tool })` says so, and every call runs through that route's own gates, so an agent does what its user can and nothing more.

```sh
pithy add mcp --floor power:agents:use
```

```ts
mcp({ floor: { power: "agents:use" } }),
```

**`floor` is required, and has no default.** `"signed-in"` admits every signed-in user, `{ power }` only a caller whose role holds it, `{ entitlement }` only a caller holding it. `pithy doctor` prints the floor in force. `database` must be the D1 binding `auth({ database })` uses; `pithy add mcp` writes it from auth's registration.

**Two screens.** `pithy ui add` writes `agent-consent.tsx`, where an agent's user signs in and approves, and `connected-applications.tsx`, where they see and revoke what they approved.

**Four tables**, `pithy_mcp_clients`, `pithy_mcp_consents`, `pithy_mcp_access_tokens` and `pithy_mcp_refresh_tokens`, in auth's database under the `mcp` migration namespace. `pithy migrate` creates them.

A Worker whose `auth({ plugins })` already composes an OAuth provider is refused: `mcp` composes the one its endpoint uses. [`docs/AGENT-ACCESS.md` §4](../../docs/AGENT-ACCESS.md#4-the-using-path) has the design.

## Server-authoritative writes

The leaderboard, rating and ledger gates open only for a caller your `resolveScopes` vouches for. A scope is an attestation about the caller, not a permission granted to the user. [`docs/server-authoritative.md`](docs/server-authoritative.md) ranks the three ways to prove it: a service binding, mTLS, and a short-lived token bound to this origin.

## License

MIT — adopter-side app value. The root `LICENSE` covers it.
