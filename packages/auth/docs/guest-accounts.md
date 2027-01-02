# Guest accounts

_This copy ships in the package because `README.md` sends an adopter to it by name._

A guest is an account with no email. Your app opens one on first launch, and the person starts using the app before they tell you who they are. It is a real account: a user id, a session, a registered device. Every route behind `requireAuth()` takes it. When the person adds an email, the account keeps its id and everything stored under it.

## Turning it on

Guests are off by default.

```ts
auth({
  baseURL: "https://api.example.com",
  methods: { guest: true },
});
```

Off, `POST /auth/sign-in/anonymous` answers 404. On, `pithy doctor` reads what gates it, below. `methods.guest` with `disableSignUp: true` is refused when the config loads, because one opens accounts and the other forbids new ones.

A guest row carries a placeholder address ending in `.invalid`, because the users table needs one. Nobody can receive mail there, and the kit sends none. Read `user.isAnonymous` from the session before you show an email. On the admin user reads the same fact is `isGuest`.

## Opening a guest on first launch

```
POST /auth/sign-in/anonymous   {}
```

It answers `{ token, user }`, like any other sign-in. `token` is the session's bearer credential. A browser gets the session cookie too.

Call it only when the app holds no session. A caller who is already a guest gets a 400, `ANONYMOUS_USERS_CANNOT_SIGN_IN_AGAIN_ANONYMOUSLY`, and keeps its session. A caller signed in to a full account gets a new guest and would swap one for the other.

In an app from `pithy ui add react-native`, call `signInAsGuest()` from `src/session.tsx` on launch. It keeps a session the phone already holds, shares one request between calls made together, and attests where the environment takes it. While the secure store cannot be read it answers `client/store_unreadable` and opens nothing, since an earlier account may be in there. Call it again once the app is in front. A suspended guest answers `auth/account_suspended`, below, and opens nothing.

Any other client uses the same function the scaffold does:

```ts
import { signInAsGuest } from "@pithy-sh/auth/src/client/api";

const opened = await signInAsGuest({ ...session.options, attestation });
if (opened.ok) await session.adopt(opened.value.token);
```

`session` is `createBearerSession`'s. Call its `load()` first, and open a guest only when that answers `empty`. No guest screen ships. The functions do, and the screen is yours.

### It is always gated

Anyone who can reach the route can open accounts, so guest sign-in is gated whenever there is a gate to apply. You cannot opt it out.

- **A native app attests**, with App Attest or Play Integrity. Give the environment an attestation block: [`attestation.md`](attestation.md). A native app has no Turnstile widget of its own, so for a mobile-only app attestation is the gate.
- **A web page solves Turnstile**, when `@pithy-sh/turnstile` is composed.

With neither, the route is open to scripts and only the rate limits slow them. `pithy doctor` warns when guests are on and production has no attestation block and no Turnstile. The warning never fails the run. [`docs/commands/doctor.md`](../../../docs/commands/doctor.md) has the line.

## Adding an email

Two routes. Both need the guest's session.

```
POST /auth/guest/email/request   { email }
POST /auth/guest/email/confirm   { email, code }
```

**Request** mails a one-time code and answers `{ requested: true }`, whether or not the address already has an account. It is gated like every other route that sends a sign-in email.

**Confirm** takes the code and answers `{ outcome, token, user }`:

| `outcome` | When | What happens |
|---|---|---|
| `added` | Nobody has the email. | The email goes on the guest's account, verified. The account keeps its id and is a guest no longer. |
| `joined` | The email belongs to an account. | The device is signed in to that account. Your [`mergeGuest` hook](#moving-what-the-guest-had) runs, then the guest is deleted. |

Either way `token` is new and the guest's old one stops working. Adopt the new one. A wrong or expired code is `INVALID_OTP` or `OTP_EXPIRED`, and nothing changes.

```ts
import { confirmGuestEmail, requestGuestEmail } from "@pithy-sh/auth/src/client/api";

await requestGuestEmail({ email }, { ...session.options, attestation });
const confirmed = await confirmGuestEmail({ email, code }, session.options);
if (confirmed.ok) await session.adopt(confirmed.value.token);
```

In the React Native scaffold, `confirmGuestEmail` in `src/session.tsx` adopts the token for you.

An account that already has an email gets 403 `auth/guest_required` from both routes. They are mounted only with `methods.emailOtp` on. With it off, a guest adds an email through a provider.

### Every other sign-in does the same

A guest does not need those two routes. A sign-in that carries the guest's credential adds the email or joins its account, with the same two outcomes:

- **The ordinary code sign-in**, `POST /auth/sign-in/email-otp`.
- **A provider's id token**, such as Apple's or Google's, at `POST /auth/sign-in/social`.
- **A provider redirect in a browser.** The guest is carried through the provider and back.
- **A provider redirect on a phone.** Trade the one-time code at `POST /auth/handoff` with the guest's `Authorization: Bearer`. The scaffold does. [`apple-signin.md`](apple-signin.md) §6 has the handoff.
- **`POST /auth/link-social`.** For a guest it answers as `/auth/sign-in/social` does, and asks for no recent sign-in.

An email the provider verified needs no code. One it did not verify is refused, with the same answer whether or not the address has an account. The guest is unchanged. A provider that is already on an account opens that account, whether or not it verified the email, and the guest joins it. A provider's name, picture and language fill only what the guest left empty. A provider with `allowSignUp: false` still adds its email to a guest, since the account already exists.

Compare `user.id` before and after to tell `added` from `joined` on these routes. Only `/guest/email/confirm` names the outcome.

**A magic link signs in and never merges.** It opens in a mail app, with nothing to say which guest asked. The person lands in the email's own account, a new one if there was none, and the guest stays as it was. In a browser that session replaces the guest's cookie. Offer a guest a code or a provider, not a link.

## Changing phones

The person has an account with an email. They install the app on a second phone.

1. The new phone has no session, so the app opens a guest. That is a second user id.
2. The person adds the same email on the new phone.
3. The answer is `joined`. The new phone now holds the first account, under its id. The new phone's guest is deleted.

One email, two devices, one account. The first phone stays signed in.

If the first phone was still a guest, there is nothing to find. Ask for an email before the person has something to lose.

Two guests that prove one email follow the same rule. The first is `added`. The second is `joined` to it.

## Moving what the guest had

On `joined`, whatever the person did as a guest sits under an id that is about to go. `mergeGuest` is where you move it.

```ts
auth({
  baseURL: "https://api.example.com",
  methods: { guest: true },
  mergeGuest: async ({ guestId, accountId }, d1) => {
    await d1.prepare("update saves set user_id = ? where user_id = ?").bind(accountId, guestId).run();
  },
});
```

It gets both ids, the D1 binding, and the same `runtime` as [the lifecycle hooks](account-lifecycle.md#hooks): `{ env, waitUntil? }`.

- **It runs before anything changes**: before the sign-in method is added to the account, before the new session exists, and before the guest is deleted.
- **If it throws, the merge stops.** The caller gets 500 `auth/guest_merge_failed`. A browser redirect carries the code as `?error=`. The guest is kept and its session still works. The account is as it was too: a provider the guest signed in with is not added to it. Your error goes to the log, never to the client. The code or provider sign-in is spent, so the person starts that step again.
- **If the guest then cannot be deleted**, the caller gets the same `auth/guest_merge_failed` and the sign-in is undone. A sign-in method it added is removed, and one the account already had stays. What your hook moved stays moved.
- **A provider that one of your own Better Auth `plugins` brings is the exception.** On a native redirect it is added to the account before the hook runs, and it stays if the hook refuses or the guest cannot be deleted.
- **Make it safe to repeat.** It runs once per sign-in, but it may run more than once for one pair: a failure after it returns sends the person round again. The update above moves nothing the second time. Adding a guest's coins to a balance would count them twice, so record the pair and skip it when you have seen it.

It runs only on `joined`. On `added` the id does not change and there is nothing to move.

**The kit moves no data.** Not yours, and not its own. Balances in `ledger`, purchases and entitlements in `payments`, scores in `leaderboard`, and ratings in `rating` stay under the guest's id unless your hook moves them. [What each capability does with a person's rows](account-lifecycle.md#what-each-capability-does-with-a-persons-rows) lists everything keyed to a user id. Decide what joining means for each: two balances may add up, two ratings do not.

### The guest is deleted softly

After the hook, the guest goes through [the ordinary deletion](account-lifecycle.md#delete-restore-and-export). Its sessions end. Its rows stay until the purge window closes, 30 days unless you set it, and then the purge erases them. It is deleted with no hook configured too.

`onUserDeleted` fires with `mergedInto`, the account's id. It is absent for every other deletion. Check it before you treat a merge as somebody leaving. No mail goes out.

## When a guest is refused

- **A suspended guest** can add no email and cannot be merged. It keeps its session, refused until the suspension ends: [A suspended guest](#a-suspended-guest).
- **A deleted guest you restore** cannot come back. Deleting ends its sessions, and a guest has no other way to sign in.
- **An email whose account is suspended or deleted** is refused with `auth/account_suspended` or `auth/account_deleted`. The guest is unchanged and the hook does not run.
- **With `methods.guest` turned off later**, guests who are signed in stay signed in, but cannot add an email. The two routes answer 404, and a code sign-in signs in to another account and leaves the guest behind. Keep it on while you have guests you care about.

## A suspended guest

[Suspending](account-lifecycle.md#suspend-and-reinstate) an account with an email ends its sessions, because the person can sign in again. A guest cannot, so its sessions stay. They open nothing while the suspension stands, and the same token opens the same account when it ends or you lift it, however long that took.

Until then every request with the guest's token is refused. Auth's own routes answer 403 `auth/account_suspended`, token refresh included, and another capability's `requireAuth()` answers 401. The refusal carries:

| Field | What it is |
|---|---|
| `message` | Your reason. |
| `params.suspendedUntil` | When the suspension ends, as ISO-8601. Absent when it has no end. |
| `params.guest` | `true`. No mail went out, and this session is the only way back. |

**Keep the credential.** `createBearerSession` does. A refused refresh does not spend the token.

**Two things still work.** The guest can delete its account with `DELETE /auth/account`, with the token it holds and no new sign-in. And you can still end its sessions by hand from the admin routes, which does lose the account for good.

**A session does not expire during the suspension.** One that was live when the suspension began has a full `sessionExpiresIn` afterwards. One that had already expired stays expired. An open-ended suspension shows its sessions expiring in the year 9999 on the admin reads, until you lift it or give it an end.

**Close live connections from `onUserSuspended`.** No session ends, so `onSessionRevoked` does not fire.

### In the app

In the React Native scaffold `signInAsGuest()` answers the refusal and opens no second account:

```ts
const outcome = await signInAsGuest();
if (!outcome.ok && outcome.code === "auth/account_suspended") {
  // outcome.reason and outcome.suspendedUntil, when the Worker gave them
}
```

`refusedAccountScreen(outcome.code)` names the screen to show. The scaffold's suspended screen gives a guest the reason and the end, does not mention a mail, and offers no sign-out. Call `signInAsGuest()` again on the next launch.

**An app you scaffolded earlier keeps its old `signInAsGuest`**, because `src/session.tsx` is yours. That one answers `{ ok: true }` for a suspended guest whose session the Worker refuses, so the person meets refusals with no reason. Take the change to `signInAsGuest` in `src/session.tsx`, and the one to `src/routes/pithy/account-suspended.tsx`, yourself. The screen reads `useHeldAccount`, which is new in `src/session.tsx`, so take that too. In a web scaffold, the screen and that hook are the whole change.

With your own client, treat `auth/account_suspended` from `/auth/get-session` as an answer. Do not open a guest over it. `suspensionOf(failure)` from `@pithy-sh/auth/src/client/lifecycle` reads the reason, the end and `guest` off the refusal, and answers `null` for any other failure.

## Limits

- **A suspension does not keep a phone out.** Deleting the app and installing it again opens a new guest.
- **A guest suspended by an older `@pithy-sh/auth` does not come back.** That version ended its sessions, and there is nothing left to hold.
- **A browser drops its own cookie.** It lasts one session lifetime from sign-in, and using the app does not extend it. A guest on the web loses its session then, suspended or not, so one whose suspension runs past that point cannot come back. Raise `sessionExpiresIn` if you open guests on the web. An app that holds the token, as a phone does, is not affected.
- **Inactivity still counts.** With [class ages](account-lifecycle.md#the-purge) set, a guest suspended for longer than the limit is soft-deleted like any idle account.
- **A lost guest is gone.** The session token is its only credential. A guest who signs out, deletes the app's data, or stays away past the session's life cannot come back, and nobody can recover it for them. The session lasts seven days by default, and one held as a token renews with use. Raise `sessionExpiresIn` if people leave your app for longer, and do not offer a guest a plain sign-out. A suspension does not count against it.
- **A guest cannot sign in again.** A route behind [`requireRecentSignIn`](recent-sign-in.md) refuses an old guest until it adds an email.
- **Apple's Hide My Email gives a different address.** The relay address does not match the person's older account, so the guest takes it as a new email.
- **Two full accounts never merge.** Signing in to one from the other just signs in.
- **Nothing clears out guests who never returned.** A `retention` block with class ages does soft-delete inactive accounts, guests included.

## The audit trail

| Action | When |
|---|---|
| `auth/guest_email_added` | A guest gained an email and kept its id. The address is not recorded. |
| `auth/guest_merged` | A guest was deleted because it joined an account. The actor is the account. The metadata has `guestId`, `mergedInto` and `purgeAfter`. It is written in place of the ordinary deletion event. |

The sign-ins around them are recorded as `auth/signin`, as always.

## Coming from the anonymous plugin

Better Auth has an `anonymous()` plugin. The kit now composes it itself, under the rules above, so `plugins: [anonymous()]` is refused when the config loads. Remove it and set `methods: { guest: true }`. To drop it without opening guests, just remove it.

**`pithy migrate` then stops once.** The plugin had created its own migration, and your database remembers it:

```
DB records 0300_auth_0002_plugin_anonymous. This project no longer declares it.
```

Nothing migrates until the two agree. The migration cannot be restored, because the plugin is now refused. Clear the record instead.

- **Dev.** Wipe the local store. Delete `.wrangler/state`, then run `pithy migrate --env dev` again.
- **Deployed.** Never reset it. Delete that one row from `pithy_migrations` in the database it names, then run `pithy migrate` for the environment again.

```sql
delete from pithy_migrations where name = '0300_auth_0002_plugin_anonymous';
```

Delete no other row. The column the plugin added, `is_anonymous` on `pithy_auth_users`, may stay. Nothing reads it.

**Accounts the plugin made are not carried over as guests.** The kit marks a guest with a new column, `is_guest`, and every existing row starts as not one. There should be none to carry: auth refuses to create an account whose email is unverified, and every sign-in through the plugin was such an account. If your database holds rows with `is_anonymous` set, they came from somewhere else, and they are yours to handle.
