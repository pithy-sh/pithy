// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError, classifyFailure } from "../error";
import { type Fetch, retryAfterOf, send } from "../rest/http";
import { createSqlClient, type SqlClient } from "../sql/client";
import { MINUTE } from "../table/define";
import { MARKER_COLUMN } from "../table/naming";

/** How long a cutover waits for its marker row before the sync fails, by default. */
export const DEFAULT_CUTOVER_TIMEOUT = 10 * MINUTE;
/** How often a cutover looks for its marker row, by default. */
export const DEFAULT_CUTOVER_INTERVAL = 15_000;

/** What `sync()` sends a marker row through, and how a cutover sees the marker land. */
export interface CutoverProbe {
  /** Send one record through a stable stream's HTTP endpoint, as `{ "value": record }`. */
  send(endpoint: string, record: Readonly<Record<string, unknown>>): Promise<void>;
  /** Whether a version's table holds the marker row. A table a sink has not created yet does not. */
  landed(namespace: string, table: string, marker: string): Promise<boolean>;
}

/** How {@link createCutoverProbe} is configured. */
export interface CutoverProbeOptions {
  readonly accountId: string;
  readonly bucket: string;
  /** A token with Pipelines Send, to send the marker, and Workers R2 SQL Read with Workers R2 Storage Read, to see it land. */
  readonly token: string;
  readonly fetch?: Fetch;
  /** A SQL client to look with, in place of one built from the account, bucket and token. */
  readonly sql?: SqlClient;
}

const MARKER = /^[a-z0-9_:-]+$/;

/** A cutover probe over Basin: HTTP ingest to send, and Basin SQL to look. */
export function createCutoverProbe(options: CutoverProbeOptions): CutoverProbe {
  const fetch = options.fetch === undefined ? {} : { fetch: options.fetch };
  const sql =
    options.sql ??
    createSqlClient({ accountId: options.accountId, bucket: options.bucket, token: options.token, ...fetch });
  return {
    async send(endpoint, record) {
      const response = await send(
        { token: options.token, ...fetch },
        { method: "POST", url: endpoint, body: [{ value: record }] },
      );
      await response.text();
      if (!response.ok) {
        throw new BasinError(
          classifyFailure(response.status, ""),
          `The marker row could not be sent: ingest answered HTTP ${response.status}.`,
          { status: response.status, ...retryAfterOf(response) },
        );
      }
    },
    async landed(namespace, table, marker) {
      if (!MARKER.test(marker)) throw new BasinError("refused", `"${marker}" is not a cutover marker.`);
      try {
        const result = await sql.query(
          `SELECT count(*) AS n FROM "${namespace}"."${table}" WHERE "${MARKER_COLUMN}" = '${marker}'`,
        );
        return Number(result.rows[0]?.n ?? 0) > 0;
      } catch (error) {
        if (error instanceof BasinError && error.kind === "not_found") return false;
        throw error;
      }
    },
  };
}

/** How {@link awaitMarker} is called. */
export interface AwaitMarkerOptions {
  readonly probe: CutoverProbe;
  readonly namespace: string;
  /** Every version's table the marker must land in. */
  readonly tables: readonly string[];
  readonly marker: string;
  readonly timeoutMs: number;
  readonly intervalMs: number;
  readonly sleep: (ms: number) => Promise<void>;
  readonly now: () => number;
}

/**
 * Wait for a marker row to land in every table, looking every `intervalMs` until `timeoutMs` has passed. Returns the
 * tables it never landed in: none when the cutover is proven.
 */
export async function awaitMarker(options: AwaitMarkerOptions): Promise<string[]> {
  const deadline = options.now() + options.timeoutMs;
  let waiting = [...options.tables];
  for (;;) {
    const still: string[] = [];
    for (const table of waiting) {
      if (!(await options.probe.landed(options.namespace, table, options.marker))) still.push(table);
    }
    waiting = still;
    if (waiting.length === 0 || options.now() >= deadline) return waiting;
    await options.sleep(Math.min(options.intervalMs, Math.max(0, deadline - options.now())));
  }
}
