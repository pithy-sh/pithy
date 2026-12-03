// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError, type BasinErrorKind } from "@pithy-sh/basin/src/error";
import type { TableWriter } from "@pithy-sh/basin/src/materialize/materialize";
import type { Fetch } from "@pithy-sh/basin/src/rest/http";
import { commandName } from "@pithy-sh/core/src/cli/command";
import { UpstreamError } from "@pithy-sh/core/src/error/pithyError";
import type { DevOrigin } from "./devOrigin";

/** The route one local bucket's window writes, backfilled days, cleared older days or row deletes go to. */
export function bucketPath(
  bucket: string,
  operation: "replace-window" | "backfill-day" | "clear-day" | "delete-rows",
): string {
  return `/buckets/${encodeURIComponent(bucket)}/${operation}`;
}

/** A local Basin's failure, as the service sends it. */
interface WireFailure {
  readonly kind?: BasinErrorKind;
  readonly message?: string;
  readonly status?: number;
}

/**
 * One call to the local lakehouse service. A failure the local Basin reports arrives as the `BasinError` it threw; a
 * service that does not answer is `core/upstream_failed`.
 */
export async function callLocal<T>(dev: DevOrigin, fetch: Fetch | undefined, path: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await (fetch ?? globalThis.fetch)(`${dev.origin}${path}`, {
      method: "POST",
      headers: { authorization: `Bearer ${dev.token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (error) {
    throw new UpstreamError(
      {
        message: "The local lakehouse is not answering.",
        action: `Check that ${commandName("dev")} is running, or stop it and run this again.`,
        detail: `POST ${dev.origin}${path} failed: ${String(error)}`,
      },
      { cause: error },
    );
  }
  const text = await response.text();
  let parsed: { success?: unknown; result?: unknown; failure?: WireFailure } | undefined;
  try {
    parsed = JSON.parse(text) as typeof parsed;
  } catch {
    parsed = undefined;
  }
  if (response.ok && parsed?.success === true) return parsed.result as T;
  const failure = parsed?.failure;
  throw new BasinError(
    failure?.kind ?? "invalid_response",
    failure?.message ?? `The local lakehouse answered ${response.status}.`,
    { status: failure?.status ?? response.status },
  );
}

/**
 * The writer that sends one local bucket's window writes, backfilled days and cleared older days to the local lakehouse
 * service, so a CLI run reaches the files a running session holds open.
 */
export function localTableWriter(dev: DevOrigin, bucket: string, fetch?: Fetch): TableWriter {
  return {
    replaceWindow: (namespace, table, scope, records) =>
      callLocal(dev, fetch, bucketPath(bucket, "replace-window"), { namespace, table, scope, records }),
    backfillDay: (namespace, table, scope, records) =>
      callLocal(dev, fetch, bucketPath(bucket, "backfill-day"), { namespace, table, scope, records }),
    clearDay: (namespace, table, scope, records, options) =>
      callLocal(dev, fetch, bucketPath(bucket, "clear-day"), {
        namespace,
        table,
        scope,
        records,
        dryRun: options?.dryRun === true,
      }),
  };
}
