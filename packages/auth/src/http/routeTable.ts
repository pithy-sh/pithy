// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type AmbientEnv, compositionEnvironment } from "@pithy-sh/core/src/env/ambient";
import { isContinuousIntegration } from "@pithy-sh/core/src/env/ci";
import { adminRouteTable, type DeclaredRoute, declareRoutes } from "@pithy-sh/core/src/http/lazyRoutes";
import { DEV_LOGIN_ROUTE } from "@pithy-sh/core/src/seed/devLogin";
import { attestationIsConfigured } from "../attestation/config";
import type { AuthConfig } from "../capability";
import {
  GUEST_EMAIL_CONFIRM_PATH,
  GUEST_EMAIL_REQUEST_PATH,
  GUEST_SIGN_IN_PATH,
  guestEmailComposed,
} from "../guest/paths";
import { handleSettings } from "../handle/config";
import type { SignInMethods } from "../instance/signInMethods";
import { authAdminRoutes } from "./guards";
import { HANDLE_PATHS } from "./handlePaths";

/**
 * Whether the dev sign-in route mounts in this composition. Two gates, independently: the composition's
 * environment is `dev`, and this is not continuous integration. `undefined`, nothing stamped, is not `dev`.
 */
export function devLoginMounts(env: AmbientEnv): boolean {
  return compositionEnvironment(env) === "dev" && !isContinuousIntegration(env);
}

/** Better Auth's sign-in endpoints for the methods composed, and the guest's own two. A method left out has none. */
function signInTable(methods: SignInMethods): (readonly ["GET" | "POST", string])[] {
  return [
    ...(methods.magicLink
      ? ([
          ["POST", "/sign-in/magic-link"],
          ["GET", "/magic-link/verify"],
        ] as const)
      : []),
    ...(methods.emailOtp
      ? ([
          ["POST", "/email-otp/send-verification-otp"],
          ["POST", "/sign-in/email-otp"],
        ] as const)
      : []),
    ...(methods.guest ? ([["POST", GUEST_SIGN_IN_PATH]] as const) : []),
  ];
}

/**
 * Every route the auth capability mounts, in the order it mounts them: the dev sign-in when it mounts, the
 * attestation routes once any environment has an attestation block, the session and account routes, the handle
 * routes under `handles`, the guest's email routes, the sign-in endpoints `methods` leaves on, the management surface, and Better Auth's catch-all last.
 */
export function authRouteTable(config: AuthConfig, devLogin: boolean): DeclaredRoute[] {
  const base = config.basePath;
  return [
    ...(devLogin ? [{ method: "GET" as const, path: DEV_LOGIN_ROUTE }] : []),
    ...(attestationIsConfigured(config.attestation)
      ? declareRoutes(base, [
          ["POST", "/attestation/challenge"],
          ["POST", "/attestation/ios/keys"],
        ])
      : []),
    ...declareRoutes(base, [
      ["POST", "/token/rotate"],
      ["GET", "/sign-in/social/start"],
      ["POST", "/handoff"],
      ["GET", "/devices"],
      ["POST", "/devices/revoke"],
      ["DELETE", "/account"],
      ["POST", "/link-social"],
      ["POST", "/unlink-account"],
      ["GET", "/profile/image"],
      ...(handleSettings(config.handles) === null
        ? []
        : ([
            ["GET", HANDLE_PATHS.own],
            ["PUT", HANDLE_PATHS.own],
            ["POST", HANDLE_PATHS.lookup],
          ] as const)),
      ...(guestEmailComposed(config.methods)
        ? ([
            ["POST", GUEST_EMAIL_REQUEST_PATH],
            ["POST", GUEST_EMAIL_CONFIRM_PATH],
          ] as const)
        : []),
      ...signInTable(config.methods),
    ]),
    ...adminRouteTable(authAdminRoutes(base, handleSettings(config.handles) !== null)),
    { method: "ALL", path: `${base}/*` },
  ];
}
