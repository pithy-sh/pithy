// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

/**
 * What a browser may know about this project's auth — the shape of `virtual:pithy/auth`.
 *
 * **This declaration is the contract, and the projection is checked against it.** It is written here
 * rather than inferred from the closure that builds it, and that is the whole point: an inferred type
 * follows whatever the producer last happened to say, so a projection that dropped `otpLength`, or that
 * started projecting `baseURL` because one screen wanted it, would take the type with it and nothing
 * would go red. Declared, both are a compile error at the `client:` that wrote them, and widening what
 * every adopter's bundle carries becomes a decision made here, on purpose.
 *
 * The `enabled: false` branch is not this capability's to produce. `resolveClientProjection` answers it
 * for a capability nobody composed, and a front end is written against the capabilities it *may* have.
 * It is declared here because it is what a browser reads, and the browser cannot tell the two apart.
 *
 * **This is the only statement of the shape.** `@pithy-sh/ui-react`'s `templates/client-env.d.ts` — the
 * ambient declaration `pithy ui add react` copies into an adopter's Worker — is generated from this type
 * by `@pithy-sh/vite`'s `clientEnvDeclaration.ts`. The unions and the per-field doc comments below
 * are emitted verbatim, so what is written here is what a screen author reads.
 */
export type AuthClientProjection =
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
