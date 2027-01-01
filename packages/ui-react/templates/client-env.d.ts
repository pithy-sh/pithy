/// <reference types="vite/client" />

// The client-safe projection of this worker's composed capabilities, served by @pithy-sh/vite.
//
// Each module is a DEFAULT export whose type is a union discriminated on `enabled`. That shape is
// deliberate. A capability that is not composed projects `{ enabled: false }` and nothing else, so a
// NAMED import of any other key would be a missing export and the build would fail — on exactly the
// case this mechanism exists to make survivable. Importing the default and narrowing cannot fail:
//
//   import turnstile from "virtual:pithy/turnstile";
//   if (!turnstile.enabled) return null;   // narrowed: sitekey, mode and token exist below this line
//
// The `virtual:pithy/*` modules are never written to disk. These declarations describe modules the
// Vite plugin serves, built from the Worker's own pithy.config.ts.
//
// **Generated, and copied here as it was emitted.** Each declaration below is a capability's
// declared client projection — `src/client/projection.ts` in @pithy-sh/auth, @pithy-sh/consent,
// @pithy-sh/i18n, @pithy-sh/payments, @pithy-sh/support and @pithy-sh/turnstile — written out by
// @pithy-sh/vite's `src/clientEnvDeclaration.ts` at kit build time. In the kit that is one
// statement of each shape and nothing to keep in step: a field a projection stops emitting is a
// compile error where it is projected, and this file moves in the same commit.
//
// In your repository it is yours, like every other seeded file. Editing it changes what your compiler
// believes and nothing about what the plugin serves.

declare module "virtual:pithy/auth" {
  /**
   * Whether this capability is composed and serving on this worker. Also the union's discriminant.
   *
   * The only named export, deliberately. Every other key is reached through the default export and a
   * narrowing — see the note at the top of this file.
   */
  export const enabled: boolean;

  const config:
    | {
        /** Auth is not composed on this worker. A screen branches rather than rendering a sign-in form. */
        enabled: false;
      }
    | {
        /** Auth is composed on this worker. */
        enabled: true;
        /** The path the auth handler mounts under, e.g. `/auth`. */
        basePath: string;
        /**
         * Which social providers are switched on in pithy.config.ts. Credentials never reach the client —
         * they are not in the config this projection can see, they are in the secrets store.
         *
         * Nested, so a screen iterates the set rather than naming four booleans. A fifth provider is one
         * key here — and until it is written here, projecting it is a compile error, not a surprise in
         * somebody's bundle.
         */
        providers: {
          /** Whether Sign in with Google is offered. */
          google: boolean;
          /** Whether Sign in with Apple is offered. */
          apple: boolean;
          /** Whether Sign in with Facebook is offered. */
          facebook: boolean;
          /** Whether Sign in with GitHub is offered. */
          github: boolean;
          /** Whether Sign in with Microsoft is offered. */
          microsoft: boolean;
        };
        /**
         * Whether each offered provider may create an account, from its `allowSignUp` toggle.
         *
         * **A second fact from {@link signUpEnabled}, and the screen needs both.** That one answers for
         * magic link and OTP; this answers per provider. A project can let email create accounts while
         * GitHub only signs existing ones in, and with only the global flag a screen would promise an
         * account directly beneath a button that will refuse.
         *
         * Optional, so a screen copied before this landed keeps compiling and reads `undefined` as "no
         * provider objects" — the state every project was in until now.
         */
        providerSignUp?: {
          /** Whether a Google sign-in may create an account. */
          google: boolean;
          /** Whether an Apple sign-in may create an account. */
          apple: boolean;
          /** Whether a Facebook sign-in may create an account. */
          facebook: boolean;
          /** Whether a GitHub sign-in may create an account. */
          github: boolean;
          /** Whether a Microsoft sign-in may create an account. */
          microsoft: boolean;
        };
        /** How many digits an email OTP carries. */
        otpLength: number;
        /** Whether signing in may provision a new user. Drives the sign-up copy. */
        signUpEnabled: boolean;
        /**
         * Which of the kit's own sign-in methods the Worker composed. A method that is `false` answers 404, so a
         * screen does not offer it.
         *
         * Optional, so a screen copied before it existed keeps compiling; absent reads as both email methods on.
         */
        methods?: {
          /** Whether a link mailed to the address signs it in. */
          magicLink: boolean;
          /** Whether a one-time code mailed to the address signs it in. */
          emailOtp: boolean;
          /**
           * Whether an app may open a guest account, with no email.
           *
           * Optional, so a config written before it existed keeps compiling; absent reads as `false`.
           */
          guest?: boolean;
        };
        /**
         * Native app attestation in this environment, when it has an attestation block. Absent, the gated
         * routes take no attestation, and a native app passes the humanity check as a web page does.
         *
         * Optional, so a screen copied before it existed keeps compiling.
         */
        attestation?: {
          /**
           * `test` where the Worker accepts the documented test assertion, so a simulator, an emulator or CI sends
           * it; `enforce` where only a real App Attest or Play Integrity assertion passes.
           */
          mode: "enforce" | "test";
          /**
           * Whether a phone on each platform can pass by attesting here. Under `enforce`, `false` where the block
           * allows no app for that platform or the Worker has no verifier for it, so that platform's phones pass the
           * humanity check.
           *
           * Optional, so a screen copied before it existed keeps compiling; absent reads as both `true`.
           */
          platforms?: {
            /** Whether an iPhone can pass with App Attest, or the test assertion. */
            ios: boolean;
            /** Whether an Android phone can pass with Play Integrity, or the test assertion. */
            android: boolean;
          };
        };
      };
  export default config;
}

declare module "virtual:pithy/consent" {
  /**
   * Whether this capability is composed and serving on this worker. Also the union's discriminant.
   *
   * The only named export, deliberately. Every other key is reached through the default export and a
   * narrowing — see the note at the top of this file.
   */
  export const enabled: boolean;

  const config:
    | {
        /** Consent is not composed on this worker. A screen branches rather than calling routes nobody serves. */
        enabled: false;
      }
    | {
        /** Consent is composed on this worker. */
        enabled: true;
        /** The path the consent routes mount under, e.g. `/consent`. The settings screen calls under it. */
        basePath: string;
      };
  export default config;
}

declare module "virtual:pithy/i18n" {
  /**
   * Whether this capability is composed and serving on this worker. Also the union's discriminant.
   *
   * The only named export, deliberately. Every other key is reached through the default export and a
   * narrowing — see the note at the top of this file.
   */
  export const enabled: boolean;

  const config:
    | {
        /**
         * The i18n capability is not composed. Every screen renders the English it was scaffolded with,
         * byte for byte as it did before any of this landed — which is what makes the capability optional.
         */
        enabled: false;
      }
    | {
        /** The i18n capability is composed, and these are the languages this project serves. */
        enabled: true;
        /** Every locale this project serves, as BCP-47 tags. The browser negotiates within this set. */
        supportedLocales: string[];
        /** The locale served when nothing in the browser chain answers. Always in `supportedLocales`. */
        defaultLocale: string;
        /** The query parameter an explicit choice arrives on — `?lang=es`. */
        queryParam: string;
        /** The `localStorage` key this device's remembered locale is written under. */
        storageKey: string;
        /**
         * The browser chain, in the order it is asked: `query`, `account`, `storage`, `server`, `default`.
         * Projected so the front end resolves in the order the project configured, not one it assumed.
         */
        browserResolvers: string[];
        /**
         * Language ranges the matcher cannot derive, as range → supported locale. Usually empty; it
         * carries the historical pairs (`nb` meaning `no`) that no truncation of a tag would reach.
         */
        exceptions: Record<string, string>;
      };
  export default config;
}

declare module "virtual:pithy/payments" {
  /**
   * Whether this capability is composed and serving on this worker. Also the union's discriminant.
   *
   * The only named export, deliberately. Every other key is reached through the default export and a
   * narrowing — see the note at the top of this file.
   */
  export const enabled: boolean;

  const config:
    | {
        /**
         * Payments is not composed, or has no catalog this environment can render. Both read the same on
         * purpose: "composed with nothing to sell" is a paywall with nothing on it, exactly like "not
         * composed", and a screen branches on one value rather than guarding.
         */
        enabled: false;
      }
    | {
        /** Payments is composed AND has a catalog this environment can render. */
        enabled: true;
        /** The environment this bundle was built for. */
        environment: string;
        /**
         * Which rails this project sells through. Apple and Google are display-only on the web — a
         * paywall shows such a product as owned-elsewhere rather than offering a buy button nothing on
         * the web can honor. A native app buys on them.
         */
        rails: {
          /** Whether the App Store rail is on. Display-only in a browser; a native app buys on it. */
          apple: boolean;
          /** Whether the Play Store rail is on. Display-only in a browser; a native app buys on it. */
          google: boolean;
          /** Whether the Stripe rail is on. */
          stripe: boolean;
          /** Whether the Lemon Squeezy rail is on. */
          lemonSqueezy: boolean;
          /** Whether the Paddle rail is on. */
          paddle: boolean;
        };
        /**
         * What Paddle.js needs to initialize, or null when the rail is off. The client token is
         * publishable by design — it is what a browser opens a checkout with — and the API key and the
         * webhook signing secret are neither here nor expressible here.
         */
        paddle: {
          /** The publishable client token Paddle.js initializes with. */
          clientToken: string;
          /** Which Paddle account the token belongs to. */
          environment: "sandbox" | "production";
          /**
           * How checkout is presented: `overlay` opens Paddle.js over your own page, `inline` renders it
           * into a container the screen provides, `hosted` redirects to Paddle's own page.
           *
           * The union is stated, not `string`. A screen switches on this to decide whether to render a
           * container at all, and the exhaustiveness is the point. It was the one field the hand-written
           * `templates/client-env.d.ts` widened, and generating that file from here is what closed it.
           */
          checkout: "overlay" | "inline" | "hosted";
        } | null;
        /** Where the payments routes mount, e.g. `/payments`. */
        basePath: string;
        /**
         * The catalog, client-safe, in the order the adopter wrote it. Every rail's SKU is publishable by
         * design — a checkout or a store purchase names one. Anything a purchase fulfills beyond its
         * entitlements stays server-side.
         */
        products: {
          /** The logical product id — what `/payments/checkout` is asked for. */
          id: string;
          /** What kind of product it is. */
          type: "consumable" | "non_consumable" | "subscription";
          /** The entitlement keys it grants. Gating code names these, never the product. */
          entitlements: string[];
          /** The display name a paywall renders. */
          name: string;
          /**
           * This product's SKU on each rail, or null where it is not sold. Keyed by rail rather than one field per
           * rail, so a screen asks `skus[rail]` and a new rail cannot leave a `purchasable()` check silently out of
           * date. Every id here is publishable by design — each is what a checkout or a store purchase names.
           */
          skus: {
            /**
             * The App Store product id a native app buys with StoreKit. Optional: a Worker on an older kit does
             * not project it, and absent reads the same as null.
             */
            apple?: string | null;
            /**
             * The Play product id a native app buys with Play Billing. Optional: a Worker on an older kit does not
             * project it, and absent reads the same as null.
             */
            google?: string | null;
            /** The Stripe price id. */
            stripe: string | null;
            /** The Lemon Squeezy variant id. */
            lemonSqueezy: string | null;
            /** The Paddle price id. */
            paddle: string | null;
          };
        }[];
        /**
         * What each entitlement key buys, keyed by the key — its display name, its quotas (a whole number,
         * or null for unlimited) and its features — so a paywall can lay tiers side by side. What the
         * caller's own holder resolves to is `GET {basePath}/entitlements`. A UX affordance, never a
         * security boundary: the server enforces every number here. The ceilings an operator's override is
         * bounded by stay server-side.
         */
        entitlements: {
          /** One declared key, by the key. */
          [key: string]: {
            /** The tier's display name — `Growth`. Not translated: it is a product name. */
            name: string;
            /** Quotas by name: a whole number, or null for unlimited. */
            quotas: Record<string, number | null>;
            /** Features by name. */
            features: Record<string, boolean>;
          };
        };
        /** What a caller holding no key gets — the free floor — or null when none is declared. */
        defaults: {
          /** Quotas by name: a whole number, or null for unlimited. */
          quotas: Record<string, number | null>;
          /** Features by name. */
          features: Record<string, boolean>;
        } | null;
      };
  export default config;
}

declare module "virtual:pithy/support" {
  /**
   * Whether this capability is composed and serving on this worker. Also the union's discriminant.
   *
   * The only named export, deliberately. Every other key is reached through the default export and a
   * narrowing — see the note at the top of this file.
   */
  export const enabled: boolean;

  const config:
    | {
        /**
         * Support is not composed, or is not serving the in-app submission routes — the only ones a
         * browser calls. A screen branches rather than rendering a compose form nothing will accept.
         */
        enabled: false;
      }
    | {
        /** Support is composed AND serving the in-app submission routes. */
        enabled: true;
        /** Where the support routes mount, e.g. `/support`. `POST {basePath}/feedback` writes in. */
        basePath: string;
        /**
         * What one submission may carry. Hold a compose form to these so the handler does not have to
         * refuse after somebody pressed Send. The taxonomy is not here: a category's text is the
         * instruction a classifier reads, not copy for a chooser.
         */
        submission: {
          /** The longest subject accepted. It becomes the thread's name in the inbox. */
          maxSubjectChars: number;
          /** The longest report body accepted. */
          maxBodyChars: number;
          /**
           * What an upload control may offer, or null when attachments are off and it renders none.
           * Null rather than absent: the projection is inlined with `JSON.stringify`, which drops an
           * undefined value and leaves a screen reading a key that is simply gone.
           */
          attachments: {
            /** How many files one submission may carry. */
            maxCount: number;
            /** The largest single file, measured on the decoded bytes. */
            maxBytes: number;
            /** The exact MIME types accepted — an allowlist, and the `accept` a file input wants. */
            allowedContentTypes: string[];
          } | null;
        };
      };
  export default config;
}

declare module "virtual:pithy/turnstile" {
  /**
   * Whether this capability is composed and serving on this worker. Also the union's discriminant.
   *
   * The only named export, deliberately. Every other key is reached through the default export and a
   * narrowing — see the note at the top of this file.
   */
  export const enabled: boolean;

  const config:
    | {
        /**
         * Turnstile is not composed, or has no renderable login widget for this environment. A screen
         * branches rather than mounting a widget that cannot solve.
         */
        enabled: false;
      }
    | {
        /** Turnstile is composed AND has a renderable login widget for this environment. */
        enabled: true;
        /** The public sitekey for the build's environment. The widget secret stays in the secrets store. */
        sitekey: string;
        /** The widget mode `protect.login` names. */
        mode: "visible" | "invisible";
        /**
         * The action label the widget must be solved for. Render it, never retype it: the sign-in route
         * asserts this exact string against the token, and dev and staging cannot notice a copy that has
         * drifted — Cloudflare's test keys answer with no action at all, so the first environment that
         * can tell is the one where a mismatch refuses every sign-in.
         */
        action: string;
        /** Where the response token goes: a body field, or a header when one is configured. */
        token: {
          /** The body field the middleware reads the token from. */
          field: string;
          /** The header it reads instead, or null when none is configured. */
          header: string | null;
        };
      };
  export default config;
}
