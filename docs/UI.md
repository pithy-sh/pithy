# Front ends: `pithy ui`

_The reader's version of this page is [pithy.sh/docs/front-ends](https://pithy.sh/docs/front-ends). This copy stays in the kit because `packages/cli/src/ui/routeAllowlist.ts` sends an adopter to it by name._

One command puts a React 19 front end inside a Worker you already have, and wires it end to end. The SPA and the API build together, deploy together, and answer on one origin. No second project, no CORS, no second deploy.

```bash
pithy ui add react --worker api
```

## What it does

It scaffolds the client into `apps/api/`, beside the Worker that serves it, and edits three files to connect them.

- **Writes the client.** A Vite entry document, a Vite config wired with the Cloudflare and React plugins, two tsconfigs, ambient types, an SPA entry, a router, styles, the one module that narrows every capability's client projection, Pithy's sign-in screens and the screens a suspended or deleted account lands on when the Worker composes `auth`, its paywall, pricing and subscription screens when it composes `payments`, the account chooser and the invitation screen when it composes `organization`, the privacy-choices screen when it composes `consent`, and one screen of your own.
- **Wires the asset routing.** An `assets` stanza in `wrangler.jsonc`: SPA fallback for anything the browser asks for, and an explicit allowlist of the API paths the Worker must answer itself.
- **Declares how it starts.** A `dev` block in `pithy.worker.jsonc` so `pithy dev` runs Vite for this Worker instead of `wrangler dev` — one process serving the SPA and the API together.
- **Records the build.** A `ui` block so `pithy deploy` builds the client before shipping the Worker.
- **Adds the dependencies.** React, `@pithy-sh/i18n`, `@pithy-sh/ui-core` and `@pithy-sh/ui-react`, Vite, the two plugins, and `@pithy-sh/vite`, at pinned versions. A `@pithy-sh/*` package your project already provides from a linked checkout gets no range written — there is no published version to name, and writing one breaks your next install.

## What it does not do

- It does not create a Worker. `pithy ui add` scaffolds into one that exists; `pithy worker add` makes new ones.
- It does not touch `src/index.ts`. Your Worker entry is untouched, before and after.
- It does not overwrite anything you wrote or edit. The one file it rewrites is `client-env.d.ts`, which is generated in the kit and not yours. See [Ownership](#ownership).
- It does not generate a client SDK, a types file, or any other build artifact to disk. What the client knows about your backend comes from virtual modules resolved in memory. See [`virtual:pithy/<capability>`](#virtualpithycapability).
- It does not take provider flags. Which social providers you offer lives in `pithy.config.ts` and nowhere else. See [Social providers](#social-providers).
- The `react` stub does not scaffold a mobile client. `react-native` does, in a directory of its own. See [React Native](#react-native).

## The layout

Everything lives in the Worker's own directory. New files are marked; the rest was already there.

```
apps/api/
  index.html                 new   Vite entry document
  vite.config.ts             new   cloudflare() + react() + pithy(), and one React
  tsconfig.client.json       new   jsx + DOM; covers src/**/*.tsx and client-env.d.ts
  tsconfig.node.json         new   types: ["node"]; covers vite.config.ts
  client-env.d.ts            new   ambient declarations for virtual:pithy/*
  src/
    index.ts                       the Worker entry — untouched
    client.tsx               new   SPA entry: creates the mount node, mounts the router
    client.test.tsx          new   the gate that fails if the mount point becomes two strings
    router.tsx               new   the two-glob router and its route guard
    router.test.tsx          new   the gate that fails if a redirect target becomes a literal
    styles.css               new   yours: the palette tokens, the reset, body
    pithy-screens.css        new   Pithy's: every class Pithy's own screens render
    pithy-config.tsx         new   narrows each virtual:pithy/* module once
    pithy-locale.tsx         new   the negotiated locale: <html lang> and the translator, one value
    pithy-locale.test.tsx    new   the gate that fails if the page stops speaking the language it declares
    session.tsx              new   --auth  session hook, signOut and useSignOut, useHeldAccount, signed-in guard
    turnstile.tsx            new   --auth  the widget and its token placement
    turnstile.test.tsx       new   --auth  the gate that fails if the widget stops reading it
    payments.tsx             new   --payments  the client bound to the base path, and the guard's data
    routes/
      pithy/sign-in.tsx      new   --auth  and otp.tsx, callback.tsx — Pithy's screens
      pithy/sign-in.test.tsx new   --auth  the gate over the magic link's callback URL
      pithy/otp.test.tsx     new   --auth  the gate that sends a refused account on to its screen
      pithy/account-suspended.tsx
                             new   --auth  and account-deleted.tsx, organization-suspended.tsx
      pithy/paywall.tsx      new   --payments  and pricing.tsx, subscription.tsx
      pithy/choose-organization.tsx
                             new   --organization  and its seeded gate
      pithy/invitation.tsx   new   --organization  where an invitation link lands, and its seeded gate
      pithy/consent.tsx      new   --consent  every purpose, and where you stand on each
      pithy/agent-consent.tsx
                             new   --auth with mcp composed  the screen an agent's authorization lands on
      pithy/agent-consent.test.tsx
                             new   --auth with mcp composed  the gate that keeps the redirect address on it
      pithy/connected-applications.tsx
                             new   --auth with mcp composed  what you approved, and the revoke
      pithy/connected-applications.test.tsx
                             new   --auth with mcp composed  the gate that calls only the verified host checked
      app/home.tsx           new   yours, written once and never again
  wrangler.jsonc             edited  assets stanza
  pithy.worker.jsonc         edited  dev block + ui block
  package.json               edited  dependencies + scripts
  tsconfig.json                      the Worker's own program — untouched

../../tsconfig.json          edited  the project's solution file: + the two programs above
```

**Both client tsconfigs are `composite`, and both are referenced.** The project's root `tsconfig.json` is a solution file — `"files": []` and a list of `references` that `tsc -b` walks — and `pithy ui add` appends the client's two programs to it. Left unreferenced they compile for nobody: `bun run typecheck` would cover the Worker and none of the client beside it. `composite` is what a reference costs, and it makes tsc write a `.tsbuildinfo`; each names one under the **project's** `dist/`, never `apps/<worker>/dist`, which Vite empties on every build.

**Why `client-env.d.ts` sits at the Worker root and not under `src/`.** The Worker's `tsconfig.json` includes `src/**/*.ts`. That glob does not match `.tsx`, so every client file being `.tsx` is what keeps the client out of the Worker's type program — no edit to the Worker's tsconfig, no DOM types leaking into Workers code. A `.d.ts` under `src/` *would* match, so the ambient declarations live one level up.

The rule that keeps this true: **no `.ts` file in the Worker program may import a `.tsx` file.** The seam is runtime-only. Cross it with an import and the browser build joins the Worker's type program.

## Ownership

Pithy writes a file **once**, and from that moment the file is yours.

- `pithy ui add` creates a file only if it does not exist. An existing file is left byte-for-byte alone and reported as kept.
- Nothing is regenerated, reformatted, merged, or patched on any later run, with one exception: `client-env.d.ts` is generated in the kit from the capabilities' declared projections, so a backfill rewrites it when it differs from the current emit and reports it as refreshed. Edit it and a backfill puts the kit's declarations back.
- A future release may add a *new* stub file — one that does not exist in your project yet. It may never rewrite one that does, `client-env.d.ts` aside.
- `src/routes/app/` is written exactly once, at the initial scaffold, and never written again. It is your application. Pithy has no business in it.

The practical upshot: edit anything. Delete `src/routes/pithy/sign-in.tsx` and write your own. Rewrite `styles.css` from scratch. Nothing upstream will argue with you, and nothing will silently revert.

**A screen's baked catalog inherits that promise, and no release will ever add a locale file to your repository.** Each screen carries its own English in a `satisfies MessageCatalog` block inside the file, so from the moment it is written those sentences are yours like the rest of it — a later release adding a line to the kit's sign-in screen changes the template in `@pithy-sh/ui-react`, never your copy. The translations of those sentences are the other half, and they are never written into your tree at all: they ship inside `@pithy-sh/i18n` and arrive as a package upgrade. So there is no locale directory to review, no merge to take, and no file here that a future release wants back.

### The tests that come with them

Some of the files Pithy writes arrive with a `.test.tsx` beside them. Those are yours too, and they are not there for coverage.

Each one watches a contract **your own next edit can break without anything going red** — the sign-in link returning to the path `callback.tsx` declares, the Turnstile widget solving for the action your config names, the app mounting into a node it creates, a guard sending you to the path its screen declares, the page speaking the language its `<html lang>` declares. Every one of those failures builds clean, typechecks, lints, and is first visible in production, or on a page you do not look at because you are signed in.

The kit used to keep these gates for itself. That meant they held right up to the moment the file became yours and stopped holding immediately after, which is the moment it starts being edited. `docs/CONVENTIONS.md` § *Seeded files* is the rule and the reasoning.

Delete them if you want — same ownership, same promise. But each one is roughly the ten minutes it would take you to work out the same failure from a 403 in production.

### Two stylesheets, and why

`src/styles.css` is yours: the palette tokens, the reset, `body`. `src/pithy-screens.css` is Pithy's, and it defines **every class name a Pithy screen renders** — `screen`, `muted`, `stack`, `secondary`, `otp`, `divider`, and the `auth*` rules that lay out the sign-in page. Pithy's screens import it themselves.

They are two files because ownership says they must be. Adding the sign-in screens to a project that already has a stylesheet — `pithy add auth`, then `pithy ui add react --auth` — writes the screens and correctly skips `styles.css`, because that file is yours. When one file held both, that run produced a sign-in screen whose classes nothing defined and reported it as created. A screen and the rules it needs are one artifact; splitting them by ownership is what lets each be written on its own schedule.

Two properties make Pithy's file safe to keep:

- **Everything in it sits in a `@layer pithy` cascade layer.** Unlayered CSS beats layered CSS regardless of order or specificity, so any rule you write wins over one of Pithy's with no `!important` and no regard for import order. Give `.screen` a different `max-width` in your own stylesheet and it takes.
- **Its palette is seven tokens read with fallbacks** — `--bg`, `--surface`, `--fg`, `--fg-muted`, `--border`, `--accent`, `--danger`. Declare them on `:root` and Pithy's screens adopt your colors; declare none and they stand up on their own, following `prefers-color-scheme`. **Declare them as a set**: a screen whose background is yours and whose text is Pithy's is the one way this can still read badly, and no fallback can detect it.

#### The check that a screen is styled, and when it runs

`pithy ui add` checks the result rather than assuming it. After writing, it reads the stylesheets actually on disk — Pithy's, yours, and any other `.css` under `src/` — and names any class a Pithy screen renders that none of them defines. Empty is the ordinary answer; anything else is the exact list to fix.

**`pithy ui sync` asks the same question again, and `--check` fails on it.** That matters more than the scaffold-time run does. `styles.css` is yours, so the ordinary way a screen goes unstyled is not a bad scaffold — it is an edit a week later. A rule deleted in a tidy-up, a `pithy-screens.css` removed because it looked generated, a redesign that renamed a token. None of that errors: the screen renders, unstyled, with a 200, and nothing anywhere says so.

So it is the same species of failure as a shadowed route, and it is gated the same way:

| Command | What it does with a finding |
|---|---|
| `pithy ui add` | Names the classes. Does not fail — the run wrote the files, and that part succeeded. |
| `pithy ui sync` | Names the classes. Does not fail — you are fixing an allowlist, not a stylesheet. |
| `pithy ui sync --check` | Names the classes and **exits 1**. This is the CI gate. |

Under `--json`, all three report the list as `unstyled`.

Two things it deliberately does not do. It does not look at `src/routes/app/` — that is your application, and a report auditing your own screens' class names is Pithy inspecting your code. And it reads only class names written as **literals**: `className="stack"` and `className={busy ? "a" : "b"}` are read, `className={SOME_CONSTANT}` is not. If you want a name checked, write it as a literal.

The fix is a rule, not a stub. `.stack {}` will pass this and change nothing on the page — restoring `src/pithy-screens.css`, or defining what you meant to define, is what the message is asking for. Deleting the class from the screen is also a fix; the screen is yours.

### Two catalogs, and why

Every screen Pithy writes renders through a translator. No sentence is a bare string in the JSX; each one is `t.t("auth/sign_in.title")`, and the English that key resolves to sits in a `satisfies MessageCatalog` block at the top of the same file.

```tsx
import type { MessageCatalog } from "@pithy-sh/core/src/i18n/catalog";
import { useTranslator } from "@pithy-sh/i18n/src/react/translator";

const EN = {
  "auth/sign_in.title": "Welcome.",
  "auth/sign_in.submit": "Email me a link",
} satisfies MessageCatalog;

export function SignInScreen(): ReactNode {
  const t = useTranslator(EN);
  return <h1>{t.t("auth/sign_in.title")}</h1>;
}
```

Like the stylesheets, they are two catalogs because ownership says they must be — and the split falls in the same place, along the same line.

`EN` is yours, and it is **the catalog that survives being copied**. It is in the file because the file is in your repository and the English cannot live in a package you might never install: a project that composes no `i18n` capability renders exactly these sentences, with no negotiation, no merge and no config, byte for byte as it did before any of this existed. Edit the words to change the English. There is no other place to change them.

The translations are Pithy's, and they are **never copied into your tree**. They ship inside `@pithy-sh/i18n` as one catalog per locale. If the Spanish for `auth/sign_in.title` lived in your repository, a typo fix or a new language could never reach you and every adopter would be a fork on the day they scaffolded.

The merge mechanism is `useTranslator`, and it puts the baked catalog **last**:

1. your own catalog, from `i18n({ messages })`, for the reader's locale,
2. that catalog for the project default,
3. Pithy's translation for the reader's locale,
4. `EN`, the sentences in the file.

Per key, never per catalog — overriding one sentence is one entry and every key you did not mention keeps flowing from the package. `useTranslator` **never throws for want of a provider**: with none, it is exactly a translator over `EN`, which is what a copied screen does in a project that never composed the capability. A key nobody has renders as the key, because a blank reads like finished copy and would ship.

Two rules keep it working. **Write copy as a key, not as a string** — a bare sentence added to a screen renders perfectly and is the one line your Spanish readers meet in English, so `packages/ui-react/src/templateCopy.test.ts` sweeps the templates for prose outside a catalog. And **key it under a real domain**: `<capability>/<path>` for a capability's screen, `app/…` for your own, which is what makes the sentence reachable from your `pithy.config.ts`. [`docs/I18N.md`](I18N.md) is the whole grammar.

### Mounting a language

The catalogs above answer *what* a screen says. What decides *which* language it says it in is one file, `src/pithy-locale.tsx`, and `client.tsx` renders the whole app inside it.

```tsx
createRoot(container).render(
  <StrictMode>
    <PithyLocale>
      <Router />
    </PithyLocale>
  </StrictMode>,
);
```

`PithyLocale` does two things that have to be one thing. It negotiates the reader's locale from `virtual:pithy/i18n` — the query parameter, this device's memory, whatever the server put on `<html lang>`, in the order your `pithy.config.ts` configured — and it puts `lang` and `dir` on the document. Then it loads that locale's catalog into a `TranslatorProvider` over the app, so every screen under it renders those words. The provider is mounted from the first render and holds `null` until the catalog lands, which reads exactly as no provider, so each screen shows its own English meanwhile. Keep it that way if you edit the file: a provider that wraps the app only once the catalog arrives changes the tree above every screen, and React remounts them all, each losing its state.

**Both come from the same resolved value, and that is the point of the file.** `lang` is a promise to assistive technology: a screen reader believes it, switches voice, and pronounces what follows with that language's phonetics. A page that declares `es` and renders English is worse for that reader than one that never negotiated at all — so the attribute and the words are one statement here, and `src/pithy-locale.test.tsx` is the gate that keeps them one after the file is yours.

With no `i18n` capability composed it renders its children untouched: no provider, no catalog fetched, no chunk downloaded, and the document keeps the `lang` your `index.html` declared. Removing the capability puts the app back exactly where it started.

Your own catalogs go on it, and they are the top layer:

```tsx
<PithyLocale messages={{ fr: { "app/home.title": "Vous y êtes." } }}>
```

That is also how a language Pithy writes nothing in gets its words. The kit ships one catalog per locale it has translated; a locale it has not renders the baked English under a correct `lang`, and what closes that gap is your entry here or in `i18n({ messages })`. [`docs/I18N.md`](I18N.md) has the resolver order, where a signed-in reader's locale lives, and what never gets translated.

### Where the templates live

The screens are real files in **`@pithy-sh/ui-react`**, a template library the CLI depends on and copies from — not string literals inside `@pithy-sh/cli`.

What it writes depends on `@pithy-sh/ui-core` at runtime. The copied screens import `useRead` and `useAction` from it, and the router takes its `<Redirect>` and the route table from it (see [Reading data, running calls, leaving](#reading-data-running-calls-leaving)). `@pithy-sh/ui-react` stays a dependency too, for the re-exports a screen scaffolded earlier imports those hooks through. Those hooks are code you upgrade rather than copies you own, so a fix to them reaches your screens with the package, not with a re-scaffold.

That is a deliberate boundary, and it is about growth. A framework's templates need that framework's toolchain to be checked: React wants `react`, `@types/react` and a `jsx: react-jsx` program, and Svelte would want an entirely different one. Keeping them in the CLI would make the CLI carry every framework's devDependencies and every framework's tsconfig purely to typecheck files it only ever copies. Each framework therefore brings its own library — `@pithy-sh/ui-react` and `@pithy-sh/ui-react-native` today, typechecked against React's DOM types and React Native's own respectively — while the stub contract that drives them stays in the CLI.

It also means the screens are ordinary source: the kit's typecheck checks them and Biome lints them, in the layout they will have once copied. A template that does not compile fails CI here, rather than in your project.

The tree mirrors the scaffolded layout one-to-one, and which files a given invocation writes is chosen by a named group in the library's manifest rather than by directory. `base` is written always; `auth` rides on the auth capability, `payments` on the payments one, `organization` on the tenancy one, and `consent` on the consent one. The groups stack rather than choose — a Worker composing both gets both screen sets, because they name disjoint files over one layout. That is what a later screen set costs too: a new group naming new files in the same tree, with no path moved, no import changed, and no change to the stub contract.

## Routing

The router is two `import.meta.glob` calls and a shadow rule.

```
src/routes/pithy/*.tsx     Pithy's screens
src/routes/app/*.tsx       yours
```

Each route module exports its own `path` alongside its component. The router reads both globs, keys the modules by their declared `path`, and lets `app/` **shadow** `pithy/`: a module in `app/` that declares the same `path` as one in `pithy/` replaces it entirely.

Two consequences worth stating plainly.

**Adding a screen needs no edit and no re-run.** Drop `src/routes/app/settings.tsx` into place with `export const path = "/settings"`, and it is routed. There is no route table to register in, no generated manifest, no `pithy ui` command to run again.

**Replacing a Pithy screen needs no fork.** Write `src/routes/app/sign-in.tsx` with `export const path = "/sign-in"` and yours wins. Pithy's file stays on disk, unmodified and inert — delete it whenever you like.

**A screen names its own path, and a guard reads it.** The router sends a signed-out visitor to the screen that declares `export const role = "sign-in"`, and a visitor short an entitlement to the one that declares `export const role = "paywall"` — at whatever `path` that screen declares. So renaming `/sign-in` to `/login` is one edit, in one file, and the redirect follows it. Claim a role from `src/routes/app/` to take the job over, exactly as you take a path over; a role nothing claims throws rather than sending anyone nowhere.

**The callback screen's path is the magic link's callback URL.** `sign-in.tsx` reads it from `callback.tsx`, so that rename is one edit too. This is the one round trip you cannot check by being signed in, which is why it is not left as two strings that agree today.

**A test beside a screen is still just a test.** Co-locate `home.test.tsx` next to `home.tsx`, as the kit asks you to everywhere else. Both globs negate `*.test.tsx` and `*.spec.tsx` — the test runner's own names for its own files — so a co-located test is registered as nothing and reaches no bundle. That negation is the one filename rule the router has, and it earns its place: without it the file is a route, and everything in it — fixtures, stub tokens, the shape of an endpoint and how it fails — is served to anyone who asks. A companion file under another tool's convention, a `.stories.tsx` say, is not covered; give it its own negation, or keep it outside `src/routes/`.

### Reading data, running calls, leaving

The seeded screens call no `useEffect` of their own, and three exports carry what those effects used to do. A screen of yours can use them the same way.

```tsx
import { useRead } from "@pithy-sh/ui-core/src/read";
import { Redirect } from "../../router";

export const path = "/projects";

export default function Projects() {
  const projects = useRead("projects", (signal) => fetch("/api/projects", { signal }).then((r) => r.json()));
  if (projects.failure) return <p>Could not load your projects.</p>;
  if (projects.value === undefined) return <p>Loading…</p>;
  if (projects.value.length === 0) return <Redirect to="/projects/new" replace />;
  return <ProjectList rows={projects.value} />;
}
```

**`useRead(key, read, options?)` loads data.** It returns `{ value, loading, failure, refresh }`. The read gets an `AbortSignal` that aborts when a newer key supersedes it or the screen unmounts, and an answer that arrives after either is dropped. A failed read lands in `failure` rather than throwing. `skip: true` makes no request until a condition holds, `deadline` (milliseconds) aborts a read nobody answers and lands it in `failure` as a `ReadTimeout`, and `once: true` runs a read at most once per key for the life of the screen, StrictMode's double mount included, for a read that costs something.

**`useAction(call)` runs a call a person triggers.** It returns `{ run, pending, failure, value }`. A newer `run` aborts the older one through the same `AbortSignal`, and an unmount aborts the call in flight and sets no state.

**`<Redirect>` leaves, as one of the states a screen renders.** When an answer means "not here", render it the way you render loading and failure: `to` for a path, or `screen` for whichever screen claims a role, plus `replace` for a correction the reader did not make and `load` to leave by a full document load. It navigates once and renders nothing, so the screen never draws its content on the way out. The route guards are built this way: a signed-out visitor to a guarded route sees the loading line and then the sign-in screen, never the route.

### Path parameters

A segment beginning `:` is a parameter, and its value arrives as a typed `params` prop.

```tsx
import type { ScreenProps } from "@pithy-sh/ui-core/src/routes";

export const path = "/invitations/:token";

export default function Invitation({ params }: ScreenProps<typeof path>) {
  return <p>Accepting {params.token}.</p>;
}
```

`ScreenProps<typeof path>` is what makes the names real: `params.token` is a `string`, and `params.tokne` does not compile. That works because `path` is a `const` string literal, which is how every screen already declares it — read the names off the pattern and there is no second place to keep them in step.

Identifier-in-path is the ordinary shape for anything arriving by link: an invitation, a password reset, a shared record, an unsubscribe confirmation. Four rules, all of them decided rather than emergent.

**A static segment beats a dynamic one, at the leftmost segment where two patterns differ in kind.** `/invitations/new` answers `/invitations/new`; `/invitations/:token` answers everything else in that position. The winner is chosen by comparing patterns, not by which glob reached a file first, so it is the same on every machine and after every rename. Two patterns of identical shape — `/a/:x` and `/a/:y` — are one route written twice; the router picks the same one every time, but it cannot pick the one you meant.

**Values are decoded once, in the router.** No screen calls `decodeURIComponent`. The path is split on `/` before decoding, so `%2F` is a slash *inside* a value rather than a segment boundary, and an id containing a slash survives the round trip. A segment whose encoding is malformed — `%zz` — does not match, and the visitor gets the not-found screen rather than a screen holding something nobody sent.

**A parameter captures at least one character.** `/invitations/` does not match `/invitations/:token`. An empty token is not a token.

**One level, and no more.** A pattern matches a path with the same number of segments. There are no wildcards, no optional segments, no nested routes and no layouts — `/a` does not answer `/a/b`. Nesting is a different and much larger request; this is the piece that was missing.

**Prefer a path over a query string for anything link-addressed.** A query string lands in referrer headers and access logs more readily than a path segment. It is not a large difference — a token in a URL is a token in a URL — but it is the wrong thing to be forced into. **A person's address goes in neither.** Pithy's own `/otp` screen is handed the address with `holdOtpAddress(email)` from `session.tsx`, which keeps it in memory and this tab's session storage, never the URL. A reload keeps it. A new tab or a bookmark has none and goes back to sign-in. An older link carrying `?email=` is read once, held, and dropped from the address bar.

### The query string

Everything above is the part of the URL that chooses a screen. The query string is the part that does not, and the router has four exports for it — because every screen that hand-rolled this met the same trap, and `/otp` was one of them.

```tsx
import { updateSearch, useSearchParam } from "../../router";

export const path = "/inbox";

export default function Inbox() {
  const open = useSearchParam("message");
  return <button onClick={() => updateSearch({ message: "42" })}>Open</button>;
}
```

**`useSearchParam(name)` reads one value, decoded, or `null`.** `useSearch()` hands back the whole query string verbatim instead — `"?message=42"`, or `""` when there is none. Both re-render on every navigation, including the browser's own Back and Forward. The raw string rather than a `URLSearchParams` is deliberate: a params object is a new object every render, so every `useMemo` and `useEffect` downstream of one re-runs forever.

**`updateSearch(patch)` writes.** A `string` sets a key, `null` clears it, and anything unmentioned is left where it was; the pathname and the hash come across untouched. It pushes a history entry, so Back closes what a click opened — pass `{ replace: true }` for a correction the reader did not make, which is what `replace(to)` is for generally.

**Use it rather than assembling the URL yourself.** `window.location.search` is `""` and never `"?"`, so a writer that appends a bare `?` after clearing its last parameter produces a URL that never equals the current one: every repeat call pushes another entry, and Back then walks through them one at a time without the page ever changing. Carrying the hash across is the other half nobody remembers.

A query value is a string from a stranger, exactly like a path parameter. A screen wanting a number, or a member of a set, validates it — the router types neither.

## `virtual:pithy/<capability>`

Your screens need to know things about the backend: which social providers are enabled, whether a Turnstile widget must render and with which public sitekey, what the auth base path is. That knowledge lives in `pithy.config.ts`, which is server-side. The bridge is a set of virtual modules served by the `pithy()` Vite plugin in `@pithy-sh/vite`. The plugin evaluates the config with `ENVIRONMENT` set to the bundle's environment, so a value the config computes from `compositionEnvironment()` — auth's `methods`, a provider on in `prod` only — is the one that environment's Worker composes.

```tsx
import auth from "virtual:pithy/auth";

if (auth.enabled) {
  // render the providers this project actually declares
}
```

The exact shape of each projection is declared in `client-env.d.ts`, which is where to look rather than guess.

**Import the default and narrow on `enabled`. Do not import a projection key by name.** A capability that is not composed projects `{ enabled: false }` and nothing else, so `import { sitekey } from "virtual:pithy/turnstile"` is a missing export — and the build fails on precisely the case the mechanism exists to survive. Each module's declared type is a union discriminated on `enabled`, so narrowing is what makes the other fields visible, and TypeScript will not let you read one without it.

The scaffold does this in one place for every screen but one. `src/pithy-config.tsx` imports each virtual module, narrows it once, and re-exports `authConfig`, `turnstileConfig`, `paymentsConfig`, `i18nConfig` and `consentConfig`; every screen but the consent screen reads those. `consentConfig.basePath` is where consent's routes mount, for your own code. The consent screen does not read it from there: it imports `virtual:pithy/consent` and narrows it itself, so it calls a Worker composing `consent({ basePath: "/privacy" })` at `/privacy` and compiles against a `src/pithy-config.tsx` written before `consentConfig` existed. A backfill such as `pithy ui add react --consent` leaves your `src/pithy-config.tsx` alone and rewrites `client-env.d.ts` when it differs from the kit's current emit, since that file is generated rather than yours, so the module the screen imports is declared. It is written by every scaffold, not by a capability's own group, precisely because it belongs to all of them. If you add a screen of your own, read it from there too — or import the virtual module directly and narrow it yourself. Either is fine; a bare named import is not.

Four things make this work the way it does.

**Each capability declares its own client-safe projection.** The capability decides what a browser may know — public sitekeys, base paths, enabled flags — and nothing else crosses. A secret cannot leak through a projection that never names it, and the decision sits in the capability that owns the data rather than in a scaffolding template that has to be kept honest by review.

**An uncomposed capability resolves to `{ enabled: false }`.** Import `virtual:pithy/turnstile` in a project that does not compose turnstile and you get a well-typed object saying so. So screens **branch**, they do not guard: no `try`/`catch` around an import, no optional chaining through three levels, no build error for asking about something you do not have.

**Nothing is generated to disk.** No `pithy-client.ts`, no `.generated/` folder, no file to gitignore, commit, or find stale. The plugin resolves the module in memory from the composed config at dev-server start and at build. There is no artifact to drift because there is no artifact.

**The types are ambient.** `client-env.d.ts` declares the `virtual:pithy/*` modules for the client tsconfig, which is why the import above type-checks with no path mapping.

That file is the one thing here that *is* an artifact, and **it is generated, not written**. Each capability declares its client projection as a type — `src/client/projection.ts`, the same type its `client:` closure is checked against — and `@pithy-sh/vite`'s `src/clientEnvDeclaration.ts` emits every one of those declarations, unions and doc comments included, at kit build time. `virtual:pithy/i18n` is one of them: locale metadata only, never catalogs, because the projection is inlined into the main chunk and a catalog there would be downloaded by every reader in every language before the first paint. So the shape has one statement and cannot drift from itself: a field a projection stops emitting is a compile error where it is projected, and the declaration changes in the same commit. #398, on #392's finding and #395's measurement.

## The sign-in screen

It is the first screen anyone sees, so it is scaffolded finished rather than bare.

**Two columns, and one of them is yours.** `src/routes/pithy/sign-in.tsx` opens with two constants:

```tsx
const BRAND: ReactNode = null;   // the panel beside the form
const MARK: ReactNode = null;    // the compact mark, for the widths the panel is not on
```

`BRAND` is the panel — your mark, your sentence, your claims. It ships empty, and the layout is correct empty: with nothing there the page is one centered column rather than a blank half. Fill it and the page becomes the two-column split. `MARK` appears in the form column at the widths where the panel is not rendered, so exactly one of the two is ever on screen.

**The panel is not stacked below the form at a narrow width — it is not rendered.** Copy under a sign-in form is copy nobody reads with a keyboard open, and it pushes the thing you came to do off the screen.

**One way in by email, and it is the magic link where one is composed.** Two passwordless paths on one screen is two things to explain, two surfaces to rate-limit, and two inboxes' worth of mail for one intent. The screen reads auth's `methods` from its projection: with both composed it mails a link, with `emailOtp` alone it mails a code and goes on to `routes/pithy/otp.tsx`, and with neither it renders the provider buttons and no email form. `routes/pithy/otp.tsx` is written either way — send a code from your own screen if you would rather have that flow with both composed. Which methods are composed is auth's config, not the screen's: [`packages/auth/README.md`](../packages/auth/README.md#email-sign-in-methods).

**A provider that cannot complete does not pretend it can.** The client projection carries booleans, never credentials, so a browser cannot tell an enabled provider from a configured one. The screen refuses the *response* instead: an authorization URL with no `client_id` is a provider switched on with a blank credential behind it, and it produces a sentence on the screen rather than a bounce to Google's own error page. A non-http(s) URL is refused on the same path, because `window.location.href = url` with a `javascript:` URL runs that script in your page.

**"No account yet? Signing in creates one." is a statement, not a link.** Passwordless has no sign-up screen to point at, so an anchor there would be a 404 dressed as an affordance. Do not style it as one.

### The provider marks, and the terms they ship under

Every provider the screen can render arrives with its logo: Google, GitHub, Apple, Facebook, Microsoft. **They are trademarks, not icons, and none of them is covered by Pithy's MIT license.** Each mark is a component of its own with its owner's rules in the doc comment above it, and that is deliberate — the rules are opposite from one provider to the next, so one parameterized `<Mark provider="…" />` would have to encode "unless it is Google" somewhere and the first tidy-up would lose it.

The short version, with the long version beside the asset:

| Mark | Color | Why |
| --- | --- | --- |
| GitHub | `currentColor` | The monochrome Invertocat is the form GitHub publishes; it follows your theme for free. |
| Google | four fixed hex fills | Google's terms forbid recolouring the mark. It answers no theme and no token. |
| Apple | `currentColor` | Apple permits black or white only — which is what `--pithy-fg` resolves to. Change `--fg` to anything else and you must override it. |
| Facebook | fixed `#1877F2` on a white disc | Meta fixes the color, and the published path cuts the "f" out, so the disc is what keeps the counter white in both themes. |
| Microsoft | four fixed hex fills | Microsoft's guidelines say not to alter the logo. The four squares are its published asset, unchanged. |

Two rules if you add a provider:

- **Never hand-draw a mark.** A wrong-shaped official logo on a credentials page is what a phishing page looks like. If you cannot source accurate path data, ship that button with no mark — label-only buttons render correctly.
- **Font Awesome's `brands/google` is a monochrome single-path G.** It is the obvious thing to reach for, it is in the package most projects already have, and it is the wrong asset for a sign-in button: Google's guidelines require the four-color mark there. The same goes for any other icon set's "google" glyph.

Apple, Google and Microsoft additionally specify the *button*, not only the mark — background, corner radius, minimum size, wording. Pithy's `.auth__provider` is a generic secondary button and makes no claim to satisfy any of them. Read their guidelines before you enable those providers in production.

## Social providers

Enabling Google is a one-line edit in `apps/api/pithy.config.ts`:

```ts
auth({ /* … */ google: { enabled: true } })
```

Then store the credentials as the `auth-google-credentials` secret and redeploy. That is the whole procedure. **There is no CLI flag** — not on `pithy ui add`, not anywhere — because a flag would freeze the provider list into scaffolded code at the moment you ran the command, and it would be wrong the first time you changed your mind. The sign-in screen reads `virtual:pithy/auth` and renders the providers your config actually declares, so config is the only source of truth and a redeploy is the only step.

## Turnstile

Turnstile is correctness here, not polish.

When your project composes `@pithy-sh/turnstile`, `@pithy-sh/auth` automatically gates its magic-link and OTP send routes, and guest sign-in where it is on, with the humanity check — no wiring, no opt-in. A sign-in form that does not render the widget therefore **cannot sign anyone in**: the request arrives without a token and is refused. This is why the widget is part of the scaffolded screen rather than something to add later.

Two boundaries the stub respects:

- The widget renders on the **magic-link and OTP form only** — the surfaces the middleware actually gates.
- **Social sign-in is never gated.** The provider runs its own bot defense, and the OAuth redirect flow carries no token to check.

**And it is sized in two places, not one.** Turnstile draws itself in a cross-origin iframe with an intrinsic size, so `width: 100%` on the host does nothing by itself: `turnstile.tsx` asks the widget for its `flexible` size, and `pithy-screens.css` keeps the column it lands in above the 300px that size stops shrinking at. Both halves are required — either alone leaves a widget that does not line up with the field above it. The stylesheet names Cloudflare's floor once, as `--pithy-check-min`, and derives the form's measure and gutter from it; `@pithy-sh/ui-react`'s `humanityCheckFit.test.ts` fails if either derivation is replaced by a number.

The public sitekey reaches the screen through `virtual:pithy/turnstile`, per environment. Sitekeys are public by design; the widget secret is never in config and never in the client — it lives in `@pithy-sh/secrets`.

**The `action` reaches it the same way, and must not be retyped.** Turnstile bakes an action label into the token at render and echoes it from siteverify; the sign-in route asserts it. So `turnstile.tsx` renders `turnstileConfig.action` rather than a string of its own — the projection is the one statement, and `@pithy-sh/turnstile`'s `TURNSTILE_LOGIN_ACTION` is where it is made. Writing the label out again anywhere is a defect nothing short of production can find: dev and staging run Cloudflare's always-pass test key, whose answer carries **no action at all**, so a drifted copy is silent in both, and the first environment that can tell is the one where the mismatch refuses every sign-in. Two gates hold it — `@pithy-sh/ui-react`'s `turnstileAction.test.tsx` (the widget carries what it is handed) and `@pithy-sh/auth`'s `turnstileActionBinding.test.ts` (the route asserts what is handed).

**And a third one is yours.** `--auth` seeds `src/turnstile.test.tsx` beside the widget. It mocks `src/pithy-config.tsx` with an action that is deliberately not a real one, renders the widget against a stubbed `window.turnstile.render`, and asserts the widget carried the canary — so a literal typed back into `turnstile.tsx` goes red on `vitest run`, in your repository, before it reaches the one environment that could otherwise tell you. `turnstile.tsx` is yours to edit the moment it lands; keeping the only gate for it here would leave the drift silent everywhere you can see. The gate names `happy-dom` in a `// @vitest-environment` docblock and needs nothing else — no Vite plugin, no alias, no kit package — because a gate that depends on your test configuration staying a particular shape is a gate that stops running the day you reshape it.

## Paywalls, and where the purchase flow lives

The payments screens are the one place the stub deliberately owns less than it looks like it does.

`pithy ui add` writes a file once and may never rewrite it. That is the right ownership rule, and it is exactly why a frozen paywall ages badly: store rules move under it. Price-change consent prompts, external purchase link entitlements, subscription-management requirements — each arrives after the file was written, and a purchase flow sitting in your repo is one Pithy cannot fix for you.

So the surface splits by what changes. **`@pithy-sh/payments` exports the hooks** — `useEntitlement`, `usePurchase`, `useSubscription`, `useCheckout`, `usePaddleCheckout`, `usePaddle`, `usePricePreview`, from `@pithy-sh/payments/src/client/hooks` — and owns the calls, the redirect-and-return dance, the error mapping, the entitlement reads, and opening a Paddle overlay or inline frame at the moment its container exists. They upgrade with a minor release. **The scaffolded screen renders and styles**, calling those hooks rather than reimplementing them. The screens are still yours to rewrite; what you inherit for free is the part that goes stale.

`src/payments.tsx` is the thin bridge: it binds every call to this project's own base path, and answers the router's entitlement guard.

### The web scaffold sells on one rail

StoreKit and Play Billing need native app code to present a purchase sheet, and a browser has none. So the `react` paywall lists every product and offers a buy button only for the ones Stripe sells; the rest read "available in the app."

| Stub | Apple | Google | Stripe |
|---|---|---|---|
| Paywall / product picker | Display only | Display only | Purchasable |
| Subscription status | Yes | Yes | Yes |
| Manage subscription | Store deep link | Store deep link | Billing Portal |
| Restore purchases | Native only — absent from web | Native only — absent from web | Not applicable |
| Entitlement route guard | Yes | Yes | Yes |

Hosted Checkout needs no SDK script and no publishable key in the page: the server mints a session, the client follows one URL, and Stripe owns everything in between. The store deep links live in the package rather than in the template, so a store moving one is a minor release.

### The entitlement route guard

A route module gates itself the way it declares a session — one export:

```tsx
export const path = "/reports";
export const entitlement = "pro";
```

An entitlement belongs to somebody, so declaring one implies the session guard: the same order the server states it in, `requireAuth()` then `requireEntitlement()`. That somebody is not always a person — a project that bills organizations holds entitlements against the company, not the employee — and the guard is unchanged by it, because the holder is resolved from the caller's session on the server. No screen names a holder, and none should: a client that could say whose entitlements to read would be a client choosing.

**It is a UX affordance, never a security boundary.** The server check is the boundary — every paid route declares `requireEntitlement()`, and no answer in the browser changes that. The guard exists so a visitor without `pro` lands on the paywall instead of watching a screen fill with 403s. Its failure direction follows from that: with payments not composed at all, the guard renders rather than blocks, exactly as the session guard does with no auth capability.

**So are the quotas and features.** `virtual:pithy/payments` carries what each tier buys — `entitlements[key].quotas` and `.features`, and the `defaults` floor — so a paywall can lay tiers side by side, and `useAllowances()` reads what the caller's own holder resolves to off `GET /payments/entitlements`: "3 of 10 seats", "SSO included". Neither is enforcement. The server's `quota(c, name)`, the kit's meters and your own route's count are what refuse the eleventh seat; a number in the browser only decides what a screen says. It starts `null`, never zero — a paywall that rendered `0 of 0` while the read was in flight would tell a paying customer they have nothing.

## Web auth: cookies, one origin, CSRF

The scaffolded client uses **cookie sessions**, and it can because the SPA and the API share an origin. The browser sends the session cookie on same-origin requests with no header work, no token juggling, and no refresh logic in your UI.

Cookie mode means CSRF protection, always, and Pithy's is `requireSameOrigin()` from `@pithy-sh/core`: every mutating route checks the request's origin against the auth config's `baseURL` and `trustedOrigins`. Same-origin deployment is what makes that check both strict and invisible.

**In `dev`, "same origin" is the address the run is actually serving on.** `baseURL` holds where you deploy, and where you deploy is HTTPS; local dev has no TLS and its port is assigned per Worker per run, so it is the one address no config file can hold. A `dev` composition therefore ignores `baseURL` and resolves `http://<the host the request arrived at>` — which is what the browser is at, so the check passes with nothing added to `trustedOrigins`, and follows the port when a second Worker shifts the allocation. It is not a wildcard: a request whose `Origin` is a neighboring worker in the same `pithy dev` run is refused like any other. The gate is one condition on the environment alone, so staging and production resolve `baseURL` verbatim and the same-origin set they build is unchanged.

The session cookie's name comes off the same resolution. Better Auth prefixes it `__Secure-` when the base URL is HTTPS, so a dev composition reads the unprefixed name — the name `pithy seed` writes. Both are computed from one place; they cannot disagree.

**Your own routes wear the same gate, and it takes no arguments.** `@pithy-sh/auth` publishes the check already bound to the origins it resolved, so `requireSameOrigin()` on a route of yours is the policy auth is enforcing — not a second copy of it that can drift. There is no origin list to pass, which is why there is no wrong one.

**A sign-out is confirmed, not assumed.** The cookie is httpOnly, so only the Worker can clear it. The scaffolded `signOut()` in `session.tsx` answers whether the session ended: true only when `/sign-out` was taken, or refused for want of a session, and a session read then answers nobody. A read that fails is no answer, so a Worker that cannot be reached or answers 5xx leaves `signOut()` false. Screens sign out through `useSignOut()`, which returns `{ run, pending, failure }` as `useAction` does: on success it leaves for sign-in by a full document load, so nothing the old session's screens held survives; on failure the person stays where they are and the screen shows that they are still signed in. In the React Native app a phone's session has ended once its bearer credential is forgotten, which happens whatever the Worker answered, and its web build checks as above; `useGo()` takes `{ load: true }` to remount every screen as it goes, which is how it leaves.

**No token is ever put in `localStorage`.** Not the access token, not the refresh token, not a copy "just for convenience". A token in `localStorage` is readable by any script that ends up on the page, and the whole point of the cookie path is that the credential is not reachable from JavaScript at all.

**Bearer is the native path.** The raw session token in secure device storage, `Authorization: Bearer` on every call, rotated before it expires, and a one-time code handed back to the app's deep link after a redirect sign-in. `createBearerSession` in `@pithy-sh/auth/src/client/bearer` does all of it, on the same auth routes, and `pithy ui add react-native` scaffolds it. This stub is a browser app, and in a browser, cookies are the right answer.

## Dev

`pithy dev` starts the whole project. A Worker with a UI contributes **one** process, not two:

- **One Vite process** runs the SPA and the Worker together, through `@cloudflare/vite-plugin`. Your React components hot-reload; your Worker code runs in workerd, in the same server, at the same address.
- **One pinned port.** The `dev.command` in `pithy.worker.jsonc` carries a `{port}` token that `pithy dev` substitutes with the port this feature reserved for this worker. `--strictPort` is passed so Vite fails loudly rather than drifting to the next free port — a worker that quietly moves breaks every sibling that was told its address ahead of time. `--configLoader runner` is passed for a different reason: it is what lets Vite load a `vite.config.ts` whose plugins are raw TypeScript, which every `@pithy-sh/*` package is. Run `vite` by hand without it and the config fails to load.
- **HMR against real bindings.** Not mocks. Your Worker talks to real Miniflare-backed D1 and KV while the client hot-reloads in front of it.
- **Shared Miniflare state at the project root.** The plugin's state path is set to `../../.wrangler/state`, which is the same store `pithy dev`, `pithy migrate`, and `pithy seed` already use. Migrate on one side and the running dev server sees it. Two Workers that declare the same `DB` binding share one database, exactly as they will in production.

Open the printed URL and both halves are there: `/` is the SPA, `/health` and `/auth/*` are the Worker.

## Production

Two steps, one origin.

```bash
pithy deploy --env prod
```

Under the hood, for a Worker carrying a `ui` block: run `ui.build` (`vite build --configLoader runner`), then `wrangler deploy`.

- `vite build` emits the client to `dist/client/**` and the built Worker to `dist/<env_name>/{index.js,wrangler.json}`, where `<env_name>` is your wrangler `name` with dashes replaced by underscores (`acme-api` → `acme_api`).
- It also writes `.wrangler/deploy/config.json`, which redirects a subsequent plain `wrangler deploy` to that built config. No `-c` flag, no path to remember.
- `wrangler deploy` runs with the Worker directory as its working directory. From a workspace root, wrangler aborts with a workspace-detection error; `pithy deploy` already runs it in the right place.

The result is one Worker, one deployment, one origin: static assets served from Cloudflare's edge, API paths served by your code, no CORS preflight anywhere in the picture.

## The `run_worker_first` allowlist

This is the one piece worth understanding before you edit `wrangler.jsonc` by hand.

Cloudflare's asset router runs **before** your Worker. With `not_found_handling: "single-page-application"`, a path with no matching asset is answered with `index.html` — and the Worker is never invoked. That is exactly right for `/settings` and exactly wrong for `/health`. `run_worker_first` is the list of paths that skip the asset router and go straight to the Worker.

So `pithy ui add` writes an **explicit allowlist derived from that Worker's real composed route table**. Not `true`, and not a convention like `/api/*` — Pithy's routes sit at capability base paths (`/auth`, `/leaderboard`, `/ledger`, `/media`, `/matchmaking`, `/payments`, `/rating`, `/multiplayer`, `/storage`, `/vector`, `/_pithy/email`) plus `/health`, and nothing lives under `/api`. An allowlist that assumed otherwise would return the SPA shell for `GET /health` and reject `POST /auth/sign-in/magic-link` with a 405.

Three rules the derivation follows:

- **Both forms, every time.** `"/auth/*"` does not match a bare `"/auth"`, so each base path is emitted as the pair `"/auth"` and `"/auth/*"`.
- **Never a bare-prefix glob.** `"/media*"` would also capture `/mediafoo`. The pair `"/media"` + `"/media/*"` captures the route table and nothing beyond it.
- **Every environment, not just this one.** A Worker has one route table *per environment*, so the list is the union across every environment the project declares plus `dev`.

### Why every environment

A capability may decide at registration whether to mount a route at all. `@pithy-sh/auth` does: `/__pithy/dev-login` exists only in a `dev` composition, because it mints a session with no credential presented and has no business in a route table that ships.

Compose the Worker once — under whatever environment the command happens to be run in — and you get the route table of *that* environment while calling it the Worker's. That is how `/__pithy/dev-login` was left off every generated allowlist: `pithy ui sync` was not a `dev` composition, so the route did not exist to be found, and `--check` reported `every route reaches the worker` while `pithy dev`'s sign-in URL landed on the SPA's 404.

So the derivation assembles the Worker once per environment and takes the union. Anything conditionally mounted — on the environment, on a flag, on a capability being composed — is covered without you naming a path. `CI` is deliberately ignored while deriving: `--check` runs in CI and `sync` runs on a laptop, and a list that differed between them could never be checked. An entry nothing serves costs a 404 from the Worker; a missing one costs a 200 with the wrong body.

`dev` is never declared in `environments` — it is local and always present — so the derivation adds it itself.

### It is derived once, and every route you mount afterwards is yours to re-derive

This is the sharp edge, and it has cut. The list is written at `pithy ui add`, from the route table as it stood that day. Every route mounted after it — by `pithy add <capability>`, and by **you, writing a route into your own app capability** — is outside the list until something re-derives it. A route outside the list is answered by the SPA shell: `200`, `text/html`, and your handler never ran. Not a 404, not a 500. The wrong body with the right status.

Nothing in your test suite catches that. Tests call handlers directly; the asset router is not in the picture. So the check is a command, and it belongs in CI:

```bash
pithy ui sync --check --worker api     # writes nothing, exits 1 on a shadowed route
pithy ui sync --worker api             # re-derives and rewrites that one key
```

```
$ pithy ui sync --check --worker api
api: the SPA shell is answering these, not the worker.
  /api/cli/device/start
  /api/organizations
Run pithy ui sync --worker api.
```

`pithy ui sync` creates no files and regenerates no screens. Run it after any `pithy add` or `pithy remove`, and after you mount a route of your own.

**One key** is literal. `not_found_handling` is written once, when `pithy ui add` finds no `assets` stanza, and from then on it is yours like any other file Pithy authored — `sync` reads it and reports it, and never rewrites it. If you set it to something other than `single-page-application`, client-side deep links stop being served the app shell and reach your Worker instead, where Hono 404s them; `sync` will tell you what the value is, not argue with it.

### Why there is a list at all

The obvious repair for a list that goes stale is to delete it. Try it and the API comes back to life: `curl /api/organizations` reaches the Worker, and deep links still serve the app shell. It looks free. It is not, and the reason is one line in Cloudflare's asset worker:

```js
if (!(has_static_routing || (navigateFlag && request.headers.get("Sec-Fetch-Mode") === "navigate")))
  configuration = { ...configuration, not_found_handling: "none" };
```

An array `run_worker_first` is what sets `has_static_routing`. With it, a path the list misses gets the shell whatever the method — the failure above. Without it, every **non**-navigation falls through to the Worker, which is why `curl` and `fetch` look fixed. The navigation half does not change: a request carrying `Sec-Fetch-Mode: navigate` still gets the shell.

Two of those requests are ones Pithy's sign-in depends on. A magic-link click lands on `/auth/magic-link/verify`, and an OAuth provider redirects to `/auth/callback/<provider>` — both top-level navigations, both onto the Worker. Delete the list and they are answered by the app shell, silently, exactly the way the stale list answered `/api/organizations`. So the list stays, and `--check` is what keeps it honest.

One route is deliberately never allowlisted: one your app capability mounts at **`/`**. In a Worker that serves a SPA, `/` is the app shell — that is what `not_found_handling` is for — so a root API route loses to the front end rather than shadowing it. If you need both, move the API route under a prefix (`/api/status` rather than `/`) and `pithy ui sync` will pick it up.

`assets.directory` is deliberately absent from the stanza. Under the Vite plugin that directory is the plugin's to set — it overwrites the key silently rather than erroring — so writing one would put a value in your config that does not describe reality.

## What gets installed

`pithy ui add` writes these into the Worker's `package.json` once, at scaffold.

| Package | Version | Role |
|---|---|---|
| `react` | 19.2.8 | The client |
| `react-dom` | 19.2.8 | The client |
| `@pithy-sh/i18n` | matching your CLI | The translator every seeded screen renders through |
| `@pithy-sh/ui-core` | matching your CLI | `useRead`, `useAction`, the redirect and the route table every seeded screen loads and leaves through |
| `@pithy-sh/ui-react` | the one your CLI copies from | The re-exports at `src/read`, `src/action` and `src/redirect` that a screen scaffolded earlier imports |
| `@types/react` | 19.2.17 | Types |
| `@types/react-dom` | 19.2.3 | Types |
| `vite` | ^8.0.16 | Dev server and build |
| `@vitejs/plugin-react` | ^6.0.4 | JSX and Fast Refresh |
| `@cloudflare/vite-plugin` | 1.64.0 | Runs the Worker in workerd inside the dev server; owns the build output |
| `wrangler` | 4.151.0 | Deploy |
| `@pithy-sh/vite` | matching your CLI | Serves the `virtual:pithy/*` modules |

**`@pithy-sh/i18n` is a dependency of the front end whether or not you compose the capability**, and that is not the pattern the auth and payments screens follow. Those are written only when their capability is composed, and their package arrives with `pithy add <capability>`. The translator is different because every seeded screen reads it — `src/router.tsx` and your home screen included, both written on every scaffold — so the import is there before you have decided anything about language. Composing nothing still renders the English baked into each screen, byte for byte: `useTranslator` with no provider is a translator over that catalog and nothing else. See [Two catalogs, and why](#two-catalogs-and-why), and [`docs/I18N.md`](I18N.md) for the rest.

**`@pithy-sh/ui-core` is a dependency on the same terms.** `src/router.tsx` and your home screen both import it, so every scaffold declares it. `@pithy-sh/ui-react` is declared beside it, at the version of the package your CLI copied the screens from, because a screen scaffolded earlier imports the hooks through its re-exports.

Two exceptions to the table, and they touch only the `@pithy-sh/*` rows.

The first is yours: if one is already provided by a checkout linked into your `node_modules`, `pithy ui add` writes no range for it. The package resolves either way, and a range naming a version the registry does not have would fail your next install.

The second is ours, and applies to a kit package that has never been published. Its version is still `0.0.0`, so there is no version to name and the line is dropped. A CLI run from a kit checkout meets this for any package added since the last release, `@pithy-sh/ui-core` and `@pithy-sh/ui-react-native` among them until they first publish; link the kit from that checkout before installing, or the install succeeds and the build fails on the missing package. Only when nothing under `@pithy-sh/*` has published does `pithy ui add` say so, with the same notice `pithy init` and `pithy worker add` print. Once a package publishes, the range is written with no change on your side.

The versions are a set, not a menu. `@vitejs/plugin-react` 6.x is the Vite-8 line — 5.1.x does not support Vite 8 — and `@cloudflare/vite-plugin` 1.64.0 peers on `vite ^6.1 || ^7 || ^8` and depends on exactly `wrangler 4.151.0`, so both are exact: a caret on the plugin resolves its next release, which wants a newer wrangler than the one pinned beside it. Moving one of them alone will not resolve.

Install with whichever package manager your project uses. Pithy does not pin you to Bun for adoption.

### One React

Two copies of React is `invalid hook call`, and the stack blames the component rather than the resolution. It is the one failure a linked checkout produces on its own, so both files that resolve modules carry the answer: `pithy ui add` writes the Worker's half, and `pithy init` ships the project root's.

Vite resolves a symlinked package from its realpath. A package linked in from somewhere else — the kit, a design system, any workspace you point at by path — therefore imports `react` out of *its* tree, not out of yours. Nothing goes wrong until the first component from that package is mounted, which in a project that owns its screens can be months.

`apps/<worker>/vite.config.ts` states it as `resolve.dedupe`. `vitest.config.ts` at your project root states the same rule as an explicit `resolve.alias`, and the difference is not style. `dedupe` re-resolves the names it is given from Vite's root: at the Worker that is a directory where `react` is a dependency, and at the project root it is a directory where React is not installed at all. `dedupe` there finds nothing, changes nothing, and says nothing — which is worse than omitting it, because it reads as covered.

The alias names no Worker. It takes the first `apps/*` that resolves React and points everything at that copy, so renaming a Worker or adding a second one changes nothing. Both files are yours from the moment they land; keep the rule, and it costs nothing the day `@pithy-sh/*` publishes and you install the kit like any other dependency.

**Nothing you can re-run adds either half to a file you already have, so what an existing project is missing depends on when each of its two files was written.** Both are written once and never rewritten. The root `vitest.config.ts` comes from `pithy init`, which does not run twice, and the only file `pithy ui add` writes outside the Worker's own directory is your root `tsconfig.json`. `pithy ui add` writes `apps/<worker>/vite.config.ts` only where no such file exists yet: it refuses the whole run when one is already there, and on a backfill it skips that file and reports it — no byte already written changes either way. `pithy ui sync` creates no files at all.

**If your front end was scaffolded after this landed, you have the Worker's half.** Your dev server and your build resolve one React; your `.tsx` tests still resolve two. Copy the head of [`templates/starter/vitest.config.ts`](https://github.com/pithy-sh/pithy/blob/main/templates/starter/vitest.config.ts) into your own — its imports, `PROJECT_ROOT`, `packageDir`, `oneReact`, `ONE_REACT` — together with the `resolve: { alias: ONE_REACT }` line it feeds into the `node` project.

**If your front end predates it too, you have neither half**, and that is the one that throws in the browser. Do the copy above, and add `resolve: { dedupe: ["react", "react-dom"] }` to `apps/<worker>/vite.config.ts` by hand — a top-level key of the object you pass `defineConfig`, beside `plugins`. No command will put it there for you. Until it is there, `invalid hook call` is exactly where it was.

## React Native

```bash
pithy ui add react-native --worker api
```

`react-native` writes an Expo app (SDK 57, React Native 0.86) for iOS, Android and the web into `apps/app/`, not into the Worker. On a phone the app calls the Worker's absolute origin with a bearer token. The web build calls it by relative path with the cookie, so it is served from the Worker's own origin. Its `pithy.worker.jsonc` runs `expo start` on the port `pithy dev` pins for it, and it has no `wrangler.jsonc`, so `pithy deploy` leaves it alone and builds nothing of it. Store builds go through EAS (`eas build`); `expo export --platform web` is the web build. `--app` names the directory, `--worker` the Worker it calls. `pithy init --target mobile` or `both` offers the same app. The screens typecheck on the next SDK too, Expo 58 with React Native 0.88, so an app moved forward with `expo install expo` keeps compiling the files Pithy wrote.

The screens are the DOM set's, in React Native primitives, under the same file names and the same string keys, so a Spanish catalog covers both. They come from `@pithy-sh/ui-react-native` and share `@pithy-sh/ui-core` with the DOM set: the route table, `useRead`, `useAction` and `<Redirect>`.

**Config is a file.** Metro cannot resolve `virtual:pithy/*`, so `src/pithy-config.generated.ts` holds the composed config as a file: auth's, i18n's, payments', Turnstile's and consent's client projections, each resolved for `dev` and for every environment the project deploys to from the Worker's config as evaluated for that environment, so a value the config computes from `compositionEnvironment()` differs per environment as it does in the Worker, and the Worker's origin in each environment. The app reads the projection for the environment `EXPO_PUBLIC_PITHY_ENV` names, so a `prod` web build renders `prod`'s Turnstile sitekey and a `staging` one `staging`'s; a build naming an environment the file holds no projection for fails, naming the field. A change in any environment's projection is drift `--check` reports. Five fields are yours and survive every rewrite: `appScheme`, the scheme a sign-in returns to, which the Worker's `trustedOrigins` must name; `universalLinkOrigin`, the https origin a sign-in or a checkout in the system browser returns through; the Google client ids; `playIntegrity`, the Google Cloud project Android attests for; and `rails`. `app.config.ts` reads the scheme and the link origin from the same file. When the Worker's config changes, run `pithy ui sync --app app`; `--check` in CI fails while the file is behind. The value is a plain object literal, written the way the scaffolded Biome prints it, and a sync reads it back without running it, after a format or a hand edit too.

**Rails, one per platform.** `rails.ios`, `rails.android` and `rails.web` name what each platform sells through: `apple` and `google` buy in the app through StoreKit and Play Billing, `stripe`, `lemonSqueezy` and `paddle` open a hosted checkout, and `none` shows the plans and sells nothing. Set them with `--ios-rail`, `--android-rail` and `--web-rail` on `pithy ui add` or `pithy ui sync --app`, at the prompt, or by editing the file. The defaults are each platform's store and the Worker's hosted rail, wherever the Worker enables them. A rail the Worker does not enable is refused by name. A hosted rail on a phone opens checkout in the system browser; whether Apple's App Store Review Guidelines (3.1.1, 3.1.3) or Google Play's payments policy allow that link out in your market is your call, not the kit's. **Paddle on a phone needs `paddle.checkout: "hosted"`** in the Worker's config: an overlay or inline checkout opens inside a web page the app does not have, and the paywall answers one with a refusal that names the line to change.

**A store purchase carries an account token.** Each one is tagged with Apple's `appAccountToken` or Google's `obfuscatedAccountId`: a random UUID, minted once per user and device and kept in the secure store, never derived from the user id. The Worker links a store account to whoever presents it first, so a guessable token would let somebody claim another's purchases.

**One origin per environment.** `origins.dev`, `origins.staging` and `origins.prod` hold where the Worker answers, and a build calls the one `EXPO_PUBLIC_PITHY_ENV` names: set it to `prod` in the `env` of an `eas.json` build profile, and the store build calls production and nothing else. EAS builds in the cloud, so a variable set only in your shell does not reach it. Unset, it is `dev`. Pithy fills staging and prod from the Worker's declared domain, its route or its `BASE_URL`, and writes `null` where none names one, a Worker that answers only on `workers.dev` among them; set that origin by hand, and `pithy ui sync` keeps it until the Worker declares one.

**Dev.** `origins.dev` is the Worker's local address, `http://localhost:<port>`. That reaches the Worker from the iOS simulator. An Android emulator reaches this machine's loopback at `10.0.2.2`, and the app makes that swap itself on Android. A device on your network reaches neither: set `origins.dev` to this machine's network address, with the Worker listening there, and `pithy ui sync` keeps it. Under `pithy dev`, a dev build calls the origin `pithy dev` exports for the Worker instead of a loopback `origins.dev`: the committed file holds the main checkout's port, and each feature worktree has its own. `pithy dev` exports it to the `expo start` it runs as `<STEM>_ORIGIN`, for the Worker `ui.worker` in the app's `pithy.worker.jsonc` names, the stem being that Worker's `wrangler.jsonc` `name` (its directory when that names none), upper-snaked. `app.config.ts` reads it with the same reader as the web build's proxy and hands it to the app as `extra.pithyDevOrigin`, and the Android swap still applies. With it unset, as under a hand-run `expo start`, or with `origins.dev` set to a network address, the app calls `origins.dev`.

**The web build, in dev and in production.** In production the web build is served from the Worker's own origin, as static assets, so its relative calls land on the Worker. Under `pithy dev` Metro serves it on its own port, and a relative call lands on Metro. So `metro.config.js` is Expo's default config with one addition from `metro-proxy.cjs`: a dev-server middleware that sends every request under the Worker's paths on to the Worker, and hands Metro the rest. The Worker's origin is the `<STEM>_ORIGIN` that `pithy dev` exports for the Worker `ui.worker` names, the same one the phone builds call, and `origins.dev` only when that is unset or the app names no Worker: each worktree has its own port, while the committed generated config holds the main checkout's, so `pithy ui add react-native` and `pithy ui sync --app` write the main checkout's port into `origins.dev` even when run in a worktree, and a hand-run `expo start` on main reaches main's Worker. The paths are the generated config's `workerPaths`: every base path the Worker's composed route table answers under, wherever a capability is mounted, which `pithy ui add react-native` and `pithy ui sync --app` write from the Worker's config. A file that lists none falls back to what each capability's `dev` projection composes and the kit's defaults for the rest: auth's and payments' base paths, auth's OAuth discovery documents, `/organizations`, consent's base path (`/consent` unless it is mounted elsewhere), `/mcp`, `/health`, and `/turnstile` when Turnstile is on. A request goes on as it came, method, headers, body and `Host` alike, so the Worker answers it as same-origin with the page and sets its cookie there. Its path is matched as the Worker will resolve it, so `/api/auth/../admin` stays with Metro, and a request target naming another host is never sent; the answer comes back with its status, every `Set-Cookie` and its body. The app's own screens are never sent: `/consent` is the screen, and the routes under it are the Worker's. Metro runs the middleware only while it serves, and `expo export` builds without it. Metro reads the config once, at start: restart it after `pithy ui sync --app`. It uses Node's own `http` and `https`, and adds no dependency.

**Sign-in returns to the app.** Auth refuses a sign-in that returns to a link its `trustedOrigins` does not name. Add `"<appScheme>://"` to it in the Worker's `pithy.config.ts`, and `universalLinkOrigin` when you set one; `pithy ui add react-native` names the exact entries.

**A redirect sign-in starts in the system browser.** The scaffolded sign-in opens the Worker's `GET /auth/sign-in/social/start` in the sign-in sheet rather than posting `/auth/sign-in/social` from the app. Better Auth checks a signed `state` cookie at the provider's callback, and only the sheet's own jar can carry it there.

**A magic link on a phone needs a universal link.** Whoever asks for a magic link chooses its challenge, and somebody else opens it, so an app that claims your custom scheme could catch the code meant for your user. The Worker hands a magic link off only to an https link in `trustedOrigins`. With `universalLinkOrigin` unset, the scaffolded sign-in offers no magic link on a phone: it emails a one-time code and goes on to `routes/pithy/otp.tsx`. Set `universalLinkOrigin` and the link is back. A Worker that composes no `emailOtp` leaves such a phone no email way in at all, so the screen shows the provider buttons alone.

**An https return needs iOS 17.4.** With `universalLinkOrigin` set, the sign-in returns on the https link, and an in-app auth session closes on an https callback only on iOS 17.4 or later. To support an older iOS, leave it unset: the sign-in returns on the custom scheme.

**Turnstile runs in a WebView on a phone.** The app draws no widget of its own. It loads the Worker's `GET /turnstile/widget` in `react-native-webview`, a page on the Worker's own origin that renders the login widget for that environment and posts the solved token back, and sends it where the Worker reads it. The WebView loads nothing but that page and Cloudflare's challenge, and drops a message from any other page. The prod widget's allowed hostnames must include the Worker's origin, or production refuses the challenge. The web build renders the widget into the page.

**A phone attests where the environment takes it.** Where auth's config has an attestation block for the build's environment, the generated config's `auth.<env>.attestation` names its mode and which platforms can pass by attesting, and every gated request, the email send among them, asks the Worker for a challenge and sends the platform's proof in the `x-pithy-attestation` header instead of a Turnstile token. No WebView renders. [`packages/auth/docs/attestation.md`](../packages/auth/docs/attestation.md) is the server side.

| Where | What the app sends |
|---|---|
| `test` mode, iOS Simulator or Android emulator | The test assertion, `pithy-test-attestation`. `dev`, `staging` and a feature deployment accept it; nothing else does. |
| `enforce` mode, iOS | App Attest. The first send registers a key: it generates one in the Secure Enclave, has Apple attest it over a challenge of its own, and posts the attestation object to the Worker's `/attestation/ios/keys`. The key's id is kept in the Keychain only when the Worker answers that it registered the key. Then that send and every later one asserts with the key over a fresh challenge and the exact body. A registration the Worker refuses is not kept, the send shows `auth/attestation_failed`, and the next send registers a new key. A key the Worker refuses at a send is dropped, and the next send registers a new one. A key the phone can no longer assert with, after a reinstall, a restore or a migration, is dropped and a new one registered on the same send. |
| `enforce` mode, Android | Play Integrity, for the Google Cloud project `playIntegrity.cloudProjectNumber` names in the generated config. Yours to set, and a sync keeps it. Each send asks for a standard-request token whose `requestHash` is the unpadded base64url of SHA-256 over the challenge followed by the exact body, and the Worker decodes it through Google with the service account stored as `auth-play-integrity-service-account`. |
| The web build, an environment with no block, an `enforce` block that allows no app for the phone's platform or whose platform the Worker has no verifier for, an iPhone without App Attest, Android with no project number | Turnstile, as before. |
| A phone that cannot attest when it tries, such as Android without Google Play services | `client/attestation_unavailable` on that send, then Turnstile for the rest of the launch. |

`src/attestation.ts` makes that choice when the app loads, and falls back to Turnstile when the device fails to attest. `@expo/app-integrity` is the app's own dependency, at `~57.0.2`, the release line versioned with Expo SDK 57; Expo's `bundledNativeModules.json` does not list it, so the scaffold pins it; `@pithy-sh/auth` takes the platform as an injected adapter and never depends on it, so a web-only or server-only project installs nothing for attestation. An enforcing environment adds App Attest's entitlement to `app.config.ts`, `development` for every build but `prod`; enable App Attest on the App ID before a store build.

**A guest on first launch.** With `methods.guest` on in the Worker's config, call `signInAsGuest()` from `src/session.tsx` when the app starts. It keeps a session the phone already holds, and opens a guest account when there is none, attesting as the table says. A suspended guest answers `auth/account_suspended`, with `reason` and `suspendedUntil` when the Worker gave them, and no second account is opened: show `refusedAccountScreen(code)`'s screen. Pass it a solved Turnstile check as `gate` for the web build. When the guest wants an email, `requestGuestEmail` from `@pithy-sh/auth/src/client/api` mails the code and `confirmGuestEmail` in `src/session.tsx` takes it and holds the new session. A redirect sign-in carries the guest too. No guest screen is scaffolded: that screen is yours. The scaffolded home hides a guest's placeholder address. [`packages/auth/docs/guest-accounts.md`](../packages/auth/docs/guest-accounts.md) is the server side.

**A refused send names the gate.** On the phone and on the web, the sign-in and code screens show the gate's sentence and its code, `turnstile/failed`, `turnstile/missing_token`, `auth/attestation_failed`, `auth/attestation_missing` or `auth/attestation_config`, and, on a phone, `client/attestation_unavailable` when the device would not attest and nothing was sent. The form stays. Every other answer goes on to the inbox or the code screen as before, so no answer tells a registered address from another. A caller reads the same code off the send's `AuthResult`; `isGateRefusal` in `@pithy-sh/auth/src/client/api` says whether it is the gate's.

**A language that flips direction needs a restart.** On a phone the language comes from the device and a choice is kept in AsyncStorage. React Native sets left-to-right or right-to-left once, at launch, so a choice that lays out the other way shows a line asking for a restart. [`docs/I18N.md`](I18N.md) § *Configuring it* has the chain.

**Consent knows a signed-out phone by its own visitor id.** A phone has no cookie, so the scaffolded transport mints a visitor id for consent alone, keeps it in the secure store, and sends it as `x-pithy-consent-visitor` on consent's requests: every request under the base path consent's projection names, so a Worker composing `consent({ basePath: "/privacy" })` is called at `/privacy` with the id on it. It is never the device id, which operators can list. A choice made signed out merges into the account at sign-in.

**The app needs Node 22.18.** Expo compiles `app.config.ts` itself, then hands its imports to Node's own `require`. Node loads a TypeScript file only by its `.ts` extension, and strips its types by default only from 22.18. So `app.config.ts` imports `./src/pithy-config.generated.ts`, `tsconfig.json` sets `allowImportingTsExtensions`, and the app's `package.json` declares `engines.node: ">=22.18"`. The Workers keep the kit's Node 22 floor.

**An older app imports the generated config with no extension, and does not load under Expo 57.** `app.config.ts` is yours, so no command rewrites it. In `apps/<app>/app.config.ts`, change `import generated from "./src/pithy-config.generated";` to `import generated from "./src/pithy-config.generated.ts";`. Then add `"allowImportingTsExtensions": true` under `compilerOptions` in `apps/<app>/tsconfig.json`. Until then `expo config` fails with `Cannot find module './src/pithy-config.generated'`, and `pithy dev` stops every Worker with it.

**React is React Native's renderer version, exactly.** React Native ships a prebuilt renderer and starts on the React it was built from alone, so the app's `package.json` pins `react` and `react-dom` to `19.2.3`, React Native 0.86's renderer, and `@types/react` to `~19.2.4`, the range `expo-doctor` checks. A caret range resolves past the renderer, and the app does not launch. The scaffold also sets `[install] linker = "hoisted"` in the project root's `bunfig.toml`, because Bun's default linker for a workspace installs `expo` twice and `expo-doctor` fails on the duplicate; [`docs/commands/ui.md`](commands/ui.md) § *React Native: an app of its own* has the details.

**An app scaffolded on 0.29.0 or earlier asks for React `^19.2.8`, and does not launch.** Its `package.json` is yours, so no command rewrites it. `pithy doctor` names the app in its `Expo apps:` block with the command that fixes it; in `apps/<app>`, run `bunx expo install react@19.2.3 react-dom@19.2.3 @types/react@~19.2.4`.

**Upgrades.** `pithy upgrade --packages` compares the React templates you copied against the version it moves to. It does not compare the React Native ones: it names each such app and leaves the diff against `@pithy-sh/ui-react-native`'s templates to you.

## See also

- [`docs/commands/ui.md`](commands/ui.md) — the binding specification for `pithy ui add|sync|list`: every flag, the `--json` shapes, and the errors.
- [`docs/commands/dev.md`](commands/dev.md) — how `pithy dev` supervises the worker set and substitutes `{port}`.
- [`docs/I18N.md`](I18N.md) — the catalog key grammar, where a reader's locale lives, and what stays English.
- [pithy.sh/docs/build/operations/deploy](https://pithy.sh/docs/build/operations/deploy) — migrate and deploy, by hand and in CI.
