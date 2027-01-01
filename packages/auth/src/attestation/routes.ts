// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { NotFoundError, ValidationError } from "@pithy-sh/core/src/error/pithyError";
import type { MiddlewareHandler } from "hono";
import type { AuthConfig } from "../capability";
import { GUEST_EMAIL_REQUEST_PATH, GUEST_SIGN_IN_PATH, guestEmailComposed } from "../guest/paths";
import type { SignInMethods } from "../instance/signInMethods";

/** The routes that send a sign-in email, under `basePath`, for the methods composed. */
export function sendRoutesFor(methods: SignInMethods): string[] {
  return [
    ...(methods.magicLink ? ["/sign-in/magic-link"] : []),
    ...(methods.emailOtp ? ["/email-otp/send-verification-otp"] : []),
  ];
}

/** The routes gated whatever the config says: every route that sends mail or opens an account with no proof. */
function alwaysGated(methods: SignInMethods): string[] {
  return [
    ...sendRoutesFor(methods),
    ...(methods.guest ? [GUEST_SIGN_IN_PATH] : []),
    ...(guestEmailComposed(methods) ? [GUEST_EMAIL_REQUEST_PATH] : []),
  ];
}

/** What a composed plugin's endpoint carries. Every one is a function with these on it. */
interface EndpointLike {
  path?: unknown;
  options?: { method?: unknown; metadata?: { SERVER_ONLY?: unknown } };
}

/** The literal paths a plugin answers a POST on, as Better Auth's router mounts them. */
function postPathsOf(plugin: AuthConfig["plugins"][number]): string[] {
  const paths: string[] = [];
  for (const endpoint of Object.values(plugin.endpoints ?? {}) as EndpointLike[]) {
    const { path, options } = endpoint;
    if (typeof path !== "string" || options?.metadata?.SERVER_ONLY) continue;
    const methods = options?.method === undefined ? ["*"] : [options.method].flat();
    if (!methods.includes("POST") && !methods.includes("*")) continue;
    const mounted = path.startsWith("/") ? path : `/${path}`;
    // A parameter or a wildcard matches more than one address, and the gate compares one.
    if (!/[:*(){}]/.test(mounted)) paths.push(mounted);
  }
  return paths;
}

/** Refuse an `attestation.routes` entry that is not a POST route this composition answers, naming it. */
export function assertAttestationRoutes(config: AuthConfig): void {
  const allowed = new Set([...alwaysGated(config.methods), ...config.plugins.flatMap(postPathsOf)]);
  for (const route of config.attestation.routes) {
    if (allowed.has(route)) continue;
    const name = route.length > 60 ? `${route.slice(0, 60)}…` : route;
    throw new ValidationError({
      message: `\`attestation.routes\` names "${name}", which is not a POST route it can gate.`,
      action: `Name a literal POST path a composed plugin adds, relative to \`basePath\`. This composition has: ${[...allowed].sort().join(", ") || "none"}.`,
      detail: `attestation.routes entry "${route}" matches no composed POST endpoint`,
    });
  }
}

/**
 * The full paths the gate covers. Better Auth serves its endpoints under `baseURL`'s own path when that has one,
 * and under `basePath` when it does not, so each route is gated at both.
 */
export function gatedPaths(config: AuthConfig): ReadonlySet<string> {
  const prefixes = new Set([config.basePath]);
  try {
    const own = new URL(config.baseURL).pathname.replace(/\/+$/, "");
    if (own) prefixes.add(own);
  } catch {
    // Not a URL: Better Auth refuses it when the instance is built.
  }
  const routes = [...alwaysGated(config.methods), ...config.attestation.routes];
  return new Set([...prefixes].flatMap((prefix) => routes.map((route) => `${prefix}${route}`)));
}

/** The path exactly as the request line carried it, before anything resolves a dot segment or a backslash. */
function rawPathOf(url: string): string {
  const scheme = url.indexOf("://");
  const start = url.indexOf("/", scheme === -1 ? 0 : scheme + 3);
  if (start === -1) return "/";
  const end = url.slice(start).search(/[?#]/);
  return end === -1 ? url.slice(start) : url.slice(start, start + end);
}

/**
 * Hold every auth request to one spelling of its path, and put the gated ones behind `guard`.
 *
 * Hono matches a route on the path as it was sent, decoded, and Better Auth on the path `URL` resolves it to. A dot
 * segment written `%2e` or a backslash makes the two disagree, and a guard mounted on a route would be passed by
 * while the endpoint behind it still ran. So a path that changes when it is resolved is a 404, and the gate asks
 * about the path both ways.
 */
export function pathGate(config: AuthConfig, guard: MiddlewareHandler | undefined): MiddlewareHandler {
  const gated = gatedPaths(config);
  return async (c, next) => {
    const { pathname } = new URL(c.req.raw.url);
    if (pathname !== rawPathOf(c.req.raw.url)) {
      throw new NotFoundError({ message: "Not found.", detail: "an auth path that is not in its resolved form" });
    }
    if (guard && (gated.has(pathname) || gated.has(c.req.path))) return guard(c, next);
    await next();
  };
}
