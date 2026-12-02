// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { BasinError } from "@pithy-sh/basin/src/error";
import { commandName } from "@pithy-sh/core/src/cli/command";
import { PithyError, UpstreamError } from "@pithy-sh/core/src/error/pithyError";
import type { BasinSqlError } from "kysely-basin/src/error";
import {
  LakehouseInvalidConfigError,
  LakehouseInvalidRowError,
  LakehouseNotSyncedError,
  LakehouseQueryRefusedError,
  syncAction,
} from "./errors";

/**
 * Where a failure happened. A `refused` or `not_found` from Basin means a different thing at each: at runtime it is an
 * environment sync has not reached, and during a sync it is a configuration sync will not act on.
 */
export type FailureSite = "runtime" | "sync";

const ROTATE = commandName("token rotate");
const CONNECT = commandName("cloudflare connect");

/**
 * Whether a value is `@pithy-sh/basin`'s error. Read by name as well as by class, because a Worker can bundle two
 * copies of the package and an `instanceof` across them is false.
 */
export function isBasinError(error: unknown): error is BasinError {
  return error instanceof Error && error.name === "BasinError" && "kind" in error;
}

/** Whether a value is `kysely-basin`'s error, by name for the same reason. */
export function isBasinSqlError(error: unknown): error is BasinSqlError {
  return error instanceof Error && error.name === "BasinSqlError";
}

function basinDetail(error: BasinError): string {
  const parts = [`basin ${error.kind}: ${error.message}`];
  if (error.status !== undefined) parts.push(`HTTP ${error.status}`);
  if (error.code !== undefined) parts.push(`code ${error.code}`);
  if (error.requestId !== undefined) parts.push(`request ${error.requestId}`);
  return parts.join("; ");
}

function fromBasinError(error: BasinError, site: FailureSite): PithyError {
  const detail = basinDetail(error);
  const options = { cause: error };
  switch (error.kind) {
    case "invalid_row":
      return new LakehouseInvalidRowError({ message: `${error.message}`, detail }, options);
    case "guard":
    case "query":
    case "too_large":
      return new LakehouseQueryRefusedError(
        {
          detail,
          ...(error.kind === "too_large"
            ? { action: "Add a LIMIT, or aggregate in the query: the result passed the byte guard." }
            : {}),
        },
        options,
      );
    case "invalid_table":
      return new LakehouseInvalidConfigError({ detail }, options);
    case "refused":
      return site === "runtime"
        ? new LakehouseNotSyncedError({ action: syncAction(), detail }, options)
        : new LakehouseInvalidConfigError({ message: error.message, detail }, options);
    case "not_found":
      return site === "runtime"
        ? new LakehouseNotSyncedError({ action: syncAction(), detail }, options)
        : new UpstreamError({ message: "Basin could not find what was asked for.", detail }, options);
    case "auth":
      return new UpstreamError(
        {
          message: "Basin refused the token.",
          action:
            site === "runtime"
              ? `The runtime token lacks Basin SQL Read or Pipelines Send. Rotate it: \`${ROTATE} runtime\` with this environment's --env.`
              : `Sign in again with \`${CONNECT}\`, which asks for the Basin scopes in a project composing lakehouse.`,
          detail,
        },
        options,
      );
    default:
      return new UpstreamError({ message: "Basin did not answer as expected.", detail }, options);
  }
}

/**
 * Any failure as the error this capability throws: a `PithyError` stays as it is, `BasinError` and `BasinSqlError`
 * become the `lakehouse/…` code or the upstream code that names what went wrong, and anything else — an abort the
 * caller asked for among them — is returned untouched.
 */
export function toLakehouseError(error: unknown, site: FailureSite = "runtime"): unknown {
  if (error instanceof PithyError) return error;
  if (isBasinError(error)) return fromBasinError(error, site);
  if (isBasinSqlError(error)) {
    const detail = [
      `kysely-basin: ${error.message}`,
      ...(error.construct === undefined ? [] : [`construct ${error.construct}`]),
      ...(error.table === undefined ? [] : [`table ${error.table}`]),
      ...(error.missing === undefined ? [] : [`missing ${error.missing.join(", ")}`]),
    ].join("; ");
    return new LakehouseQueryRefusedError({ detail }, { cause: error });
  }
  return error;
}

/** Run `work`, translating whatever it throws or rejects with. */
export async function translated<T>(work: () => Promise<T>, site: FailureSite = "runtime"): Promise<T> {
  try {
    return await work();
  } catch (error) {
    throw toLakehouseError(error, site);
  }
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    (typeof value === "object" || typeof value === "function") &&
    value !== null &&
    typeof (value as { then?: unknown }).then === "function"
  );
}

/** Whether a value is a Kysely instance or builder worth following: one that can compile or run a query. */
function isQuerySurface(value: unknown): value is object {
  if (typeof value !== "object" || value === null) return false;
  const surface = value as Record<string, unknown>;
  return (
    typeof surface.execute === "function" ||
    typeof surface.compile === "function" ||
    typeof surface.selectFrom === "function"
  );
}

/**
 * A Kysely instance through which no Basin error escapes. Every method is called on the real object, so Kysely's
 * private fields still resolve; a builder it returns is wrapped the same way, a promise it returns rejects with the
 * translated error, and a synchronous throw — the guard refuses at compile — is translated where it is thrown.
 */
export function shielded<T extends object>(target: T): T {
  return new Proxy(target, {
    get(object, property) {
      const value = Reflect.get(object, property, object) as unknown;
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        let result: unknown;
        try {
          result = (value as (...a: unknown[]) => unknown).apply(object, args);
        } catch (error) {
          throw toLakehouseError(error);
        }
        if (isThenable(result)) {
          return Promise.resolve(result).catch((error: unknown) => {
            throw toLakehouseError(error);
          });
        }
        return isQuerySurface(result) ? shielded(result) : result;
      };
    },
  });
}
