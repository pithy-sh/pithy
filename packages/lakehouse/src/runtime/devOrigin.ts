// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Fetch } from "@pithy-sh/basin/src/rest/http";
import { parseManifest, type VersionManifest } from "@pithy-sh/basin/src/versions/manifest";
import { commandName } from "@pithy-sh/core/src/cli/command";
import { UpstreamError } from "@pithy-sh/core/src/error/pithyError";
import { LAKEHOUSE_ORIGIN_VAR } from "@pithy-sh/core/src/worker/identity";
import { kebabName } from "../define/lakehouse";
import { LakehouseInvalidConfigError, LakehouseNotSyncedError } from "../error/errors";

/** The account id the local Basin answers for. */
export const LOCAL_ACCOUNT_ID = "local";

/** The one environment the dev var is honored in. */
const LOCAL_ENVIRONMENT = "dev";

/** The user name the token travels under in the var. The token is the password. */
const USER = "pithy";

const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** Where the local lakehouse service answers, and the token every request to it carries. */
export interface DevOrigin {
  /** `http://127.0.0.1:<port>`. */
  readonly origin: string;
  readonly token: string;
}

/** The dev var's value for an origin and its token. */
export function devOriginValue(dev: DevOrigin): string {
  const url = new URL(dev.origin);
  url.username = USER;
  url.password = dev.token;
  return url.href.replace(/\/$/, "");
}

/**
 * Read the dev var. A value that does not name a loopback `http` origin with a token is refused rather than read as
 * no var, since a Worker that quietly fell through to Basin from a broken var would send dev rows somewhere real.
 */
export function parseDevOrigin(value: string): DevOrigin {
  const refused = () =>
    new LakehouseInvalidConfigError({
      message: `${LAKEHOUSE_ORIGIN_VAR} is not a local lakehouse origin.`,
      action: `Restart ${commandName("dev")}, which writes ${LAKEHOUSE_ORIGIN_VAR}. Never set it by hand.`,
    });
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw refused();
  }
  if ((url.protocol !== "http:" && url.protocol !== "https:") || !LOOPBACK.has(url.hostname) || url.password === "") {
    throw refused();
  }
  return { origin: url.origin, token: decodeURIComponent(url.password) };
}

/**
 * The local lakehouse service a Worker's queries and inserts go to, or `undefined` when they go to Basin. Only `dev`
 * honors the var, so a deployed Worker never sends a row to a loopback origin whatever its vars say. The environment
 * is `environment` when given, the Worker's `ENVIRONMENT` var otherwise.
 */
export function devOriginFor(env: Record<string, unknown>, environment?: string): DevOrigin | undefined {
  const named = environment ?? (typeof env.ENVIRONMENT === "string" ? env.ENVIRONMENT : undefined);
  if (named !== LOCAL_ENVIRONMENT) return undefined;
  const value = env[LAKEHOUSE_ORIGIN_VAR];
  if (typeof value !== "string" || value === "") return undefined;
  return parseDevOrigin(value);
}

/** The bucket a lakehouse's local tables are kept as, and the name of its DuckDB file: `lakehouse-<name>`. */
export function localLakehouseBucket(lakehouse: string): string {
  return `lakehouse-${kebabName(lakehouse)}`;
}

/** The path the service serves one local bucket's version manifest at. */
export function localVersionsPath(bucket: string): string {
  return `/versions/${encodeURIComponent(bucket)}`;
}

/**
 * The version manifest the local service keeps for one bucket, every live stream pointed at the service's own
 * ingest route. A bucket the session does not serve is `lakehouse/not_synced`; a service that does not answer is
 * `core/upstream_failed`, naming `pithy dev`.
 */
export async function fetchLocalVersions(dev: DevOrigin, bucket: string, fetch?: Fetch): Promise<VersionManifest> {
  const url = `${dev.origin}${localVersionsPath(bucket)}`;
  const unanswered = (detail: string, cause?: unknown) =>
    new UpstreamError(
      {
        message: "The local lakehouse is not answering.",
        action: `Check that ${commandName("dev")} is running.`,
        detail,
      },
      cause === undefined ? undefined : { cause },
    );
  let response: Response;
  try {
    response = await (fetch ?? globalThis.fetch)(url, { headers: { authorization: `Bearer ${dev.token}` } });
  } catch (error) {
    throw unanswered(`GET ${dev.origin}${localVersionsPath(bucket)} failed: ${String(error)}`, error);
  }
  if (response.status === 404) {
    throw new LakehouseNotSyncedError({
      message: "This lakehouse is not running locally.",
      action: `Restart ${commandName("dev")}: it syncs every lakehouse the project's Workers compose.`,
      detail: `the local lakehouse service has no bucket ${bucket}`,
    });
  }
  const text = await response.text();
  if (!response.ok) throw unanswered(`GET versions for ${bucket} answered ${response.status}`);
  try {
    return parseManifest(JSON.parse(text) as unknown);
  } catch (error) {
    throw unanswered(`the versions for ${bucket} are not a manifest`, error);
  }
}
