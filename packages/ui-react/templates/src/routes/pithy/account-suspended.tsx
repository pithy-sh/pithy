import type { MessageCatalog } from "@pithy-sh/core/src/i18n/catalog";
import { useTranslator } from "@pithy-sh/i18n/src/react/translator";
import { Redirect } from "../../router";
import { useHeldAccount, useSignOut } from "../../session";
import "../../pithy-screens.css";

export const path = "/account-suspended";

// Where a suspended account is sent: the sign-in and callback screens route here on
// `auth/account_suspended`, by this role rather than by the path above, so renaming the path moves both.
export const role = "account-suspended";

// Pithy's screen. Yours to override: put your own file at this path under src/routes/app/ and it wins.
//
// **The reason is shown to a guest, and to nobody else.** An account with an email was mailed it. A guest has no
// address, so the screen asks the Worker, which answers the guest's own session with the reason and the end. It never
// reads either off this page's URL: a sentence there is a sentence anybody can write.
//
// **A guest is offered no sign-out.** Its session is the only way back to its account, which opens again when the
// suspension ends. A guest in good standing is here because it tried to sign in to another account, and that one is
// suspended: the screen says so, and offers the way back to the app. Until the Worker has said whose session this is, the screen offers none and says nothing about mail.

/** This screen's English, baked in — the only catalog that survives being copied into your repository. */
const EN = {
  "auth/suspended.title": "Your account is suspended.",
  "auth/suspended.body": "You cannot sign in or use this app while it is suspended.",
  "auth/suspended.detail": "We emailed the reason to the address on your account.",
  "auth/suspended.contact": "If you think this is a mistake, reply to that email.",
  "auth/suspended.guest_body": "You cannot use this app while it is suspended.",
  "auth/suspended.guest_reason": "The reason: {reason}",
  "auth/suspended.guest_until": "It ends on {date}.",
  "auth/suspended.guest_kept": "Your account stays on this device, and opens again when the suspension ends.",
  "auth/suspended.other_title": "That account is suspended.",
  "auth/suspended.other_body": "You cannot sign in to it while it is suspended.",
  "auth/suspended.other_detail": "We emailed the reason to its address.",
  "auth/suspended.other_back": "Back to the app",
  "auth/suspended.unread": "We couldn't read your account, so there is nothing more to show yet.",
  "auth/suspended.check": "Check again",
  "auth/suspended.sign_out": "Sign out",
  "auth/suspended.sign_out_failed": "We couldn't sign you out, so you're still signed in. Try again.",
} satisfies MessageCatalog;

/** How the end is written: a suspension can be hours long, so the time is part of it. */
const ENDS: Intl.DateTimeFormatOptions = { dateStyle: "long", timeStyle: "short" };

export default function AccountSuspended() {
  const t = useTranslator(EN);
  const signOut = useSignOut();
  const held = useHeldAccount();
  const { account } = held;
  const guest = account?.guest === true;
  // A guest who may act: the refusal that led here was for the other account it tried to sign in to.
  const other = guest && account.live;
  const suspension = guest ? account.suspension : null;

  if (held.back) return <Redirect to="/" load />;

  return (
    <main className="screen">
      <h1>{t.t(other ? "auth/suspended.other_title" : "auth/suspended.title")}</h1>
      <p>{t.t(other ? "auth/suspended.other_body" : guest ? "auth/suspended.guest_body" : "auth/suspended.body")}</p>
      {suspension?.reason ? <p>{t.t("auth/suspended.guest_reason", { reason: suspension.reason })}</p> : null}
      {suspension?.suspendedUntil ? (
        <p>{t.t("auth/suspended.guest_until", { date: t.formatDate(new Date(suspension.suspendedUntil), ENDS) })}</p>
      ) : null}
      {suspension ? <p className="muted">{t.t("auth/suspended.guest_kept")}</p> : null}
      {other ? (
        <>
          <p className="muted">{t.t("auth/suspended.other_detail")}</p>
          <p className="muted">{t.t("auth/suspended.contact")}</p>
        </>
      ) : null}
      {account && !guest ? (
        <>
          <p className="muted">{t.t("auth/suspended.detail")}</p>
          <p className="muted">{t.t("auth/suspended.contact")}</p>
          <div className="stack">
            {signOut.failure ? <p role="alert">{t.t("auth/suspended.sign_out_failed")}</p> : null}
            {/* A session may still be on this device; ending it is what lets somebody else sign in here. */}
            <button type="button" className="secondary" disabled={signOut.pending} onClick={() => void signOut.run()}>
              {t.t("auth/suspended.sign_out")}
            </button>
          </div>
        </>
      ) : null}
      {guest || held.failure ? (
        <div className="stack">
          {held.failure ? <p role="alert">{t.t("auth/suspended.unread")}</p> : null}
          <button type="button" className="secondary" disabled={held.loading} onClick={held.check}>
            {t.t(other ? "auth/suspended.other_back" : "auth/suspended.check")}
          </button>
        </div>
      ) : null}
    </main>
  );
}
