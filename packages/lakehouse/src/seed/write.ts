// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { runBackfill } from "@pithy-sh/basin/src/backfill/backfill";
import type { TableWriter } from "@pithy-sh/basin/src/materialize/materialize";
import { rowKeyColumns } from "@pithy-sh/basin/src/read/targets";
import type { Fetch } from "@pithy-sh/basin/src/rest/http";
import type { Table } from "@pithy-sh/basin/src/table/define";
import { insertRows, validateRows } from "@pithy-sh/basin/src/write/insert";
import { PithyError, PreconditionFailedError } from "@pithy-sh/core/src/error/pithyError";
import type { LakehouseSeedGroup } from "@pithy-sh/core/src/seed/seed";
import type { LakehouseCapability } from "../capability";
import type { LakehouseDefinition } from "../define/lakehouse";
import { LakehouseInvalidConfigError } from "../error/errors";
import { type CliCredential, isBasinError, translated } from "../error/wrap";
import { lockEntry, streamTakes } from "../lock/lockfile";
import { type DevOrigin, fetchLocalVersions, localLakehouseBucket } from "../runtime/devOrigin";
import { localTableWriter } from "../runtime/localWriter";

type NameOf<T> = T extends Table<infer Name> ? Name : never;
type InputOf<T extends readonly Table[], N> =
  Extract<T[number], Table<N & string>> extends Table<string, infer S> ? S["_input"] : never;

/**
 * Author a typed lakehouse seed group. The definition binds `table` and `rows` to the table's Zod object at compile
 * time; the writer resolves the same object from the Worker's composition and validates every row against it.
 */
export function lakehouseSeedGroup<const T extends readonly Table[], const N extends NameOf<T[number]>>(
  lakehouse: LakehouseDefinition<string, T>,
  table: N,
  rows: readonly InputOf<T, N>[],
): LakehouseSeedGroup<InputOf<T, N>> {
  return { lakehouse: lakehouse.name, table, rows };
}

/** What writing one seed group did. */
export interface LakehouseSeedResult {
  readonly lakehouse: string;
  readonly table: string;
  readonly rows: number;
  /**
   * Rows written: those the stream accepted and those backfilled into their own days. 0 when the environment has no
   * synced version of the table's current schema.
   */
  readonly written: number;
  /** Of those, rows older than now less the table's `maxLateness`, backfilled into their own days. */
  readonly backfilled?: number;
  /** Why nothing was written, when nothing was. */
  readonly skipped?: "not_synced";
}

/**
 * Write one seed group into a synced environment: every row validated against the table's Zod object before any is
 * sent. Rows newer than now less the table's `maxLateness` are posted to the newest version's stream over HTTP; older
 * ones are backfilled into their own days, as `backfill()` writes them, so a read of a past window finds them. On
 * Basin both go with the token `token` resolves, the old rows through Basin Catalog; in `dev` both go to the local
 * lakehouse service with its own token. On a table with a latest-wins or dedupe key the backfill replaces each day's
 * copies, so a rerun leaves one; a table with neither appends, as `append: true` does. An environment with no version
 * of the table is skipped and says so, never written somewhere else, and so is one whose newest version predates a
 * change to the Zod object, since that stream takes the old schema. A group naming a lakehouse or table the Worker
 * does not compose is refused.
 */
export async function writeLakehouseSeed(
  group: LakehouseSeedGroup,
  options: {
    readonly capability: Pick<LakehouseCapability, "lakehouseConfig">;
    readonly env: string;
    /** The credential rows are written with on Basin, asked for only when there is something to write. */
    readonly token: () => Promise<string>;
    readonly fetch?: Fetch;
    readonly now?: () => Date;
    /**
     * Whose credential `token` resolves to: a person's, or CI's `ci-system`. It decides what a refused credential's
     * action asks for. Default `session`.
     */
    readonly credential?: CliCredential;
    /** The writer old rows are backfilled through. Default: the local service's in `dev`, Basin Catalog otherwise. */
    readonly writer?: TableWriter;
    /**
     * The local lakehouse service to write to instead, in `dev`: a running `pithy dev` session's, or one `pithy seed`
     * opened itself. Rows go to its newest local version with its token, and neither the lockfile nor `token` is read.
     */
    readonly local?: DevOrigin;
  },
): Promise<LakehouseSeedResult> {
  const definition = options.capability.lakehouseConfig.lakehouses.find((one) => one.name === group.lakehouse);
  const table = definition?.tables.find((one) => one.name === group.table);
  if (definition === undefined || table === undefined) {
    throw new LakehouseInvalidConfigError({
      message: `Seed targets ${group.lakehouse}.${group.table}, which this Worker's lakehouse() does not declare.`,
      action: "Declare the table in defineLakehouse(), or fix the seed group's lakehouse and table names.",
    });
  }
  const local = options.local;
  const fetch = options.fetch === undefined ? {} : { fetch: options.fetch };
  const entry =
    local === undefined ? lockEntry(options.capability.lakehouseConfig.lock, options.env, definition.name) : undefined;
  const versions =
    local === undefined
      ? entry?.versions
      : await fetchLocalVersions(local, localLakehouseBucket(definition.name), options.fetch);
  const newest = versions?.tables[table.name]?.versions.at(-1);
  const base = { lakehouse: definition.name, table: table.name, rows: group.rows.length };
  if (
    versions === undefined ||
    newest === undefined ||
    newest.endpoint === null ||
    !streamTakes(newest, table.fields)
  ) {
    return { ...base, written: 0, skipped: "not_synced" };
  }
  const writerFor = async (token: string): Promise<TableWriter> => {
    if (options.writer !== undefined) return options.writer;
    if (local !== undefined) return localTableWriter(local, localLakehouseBucket(definition.name), options.fetch);
    const { createCatalogWriter } = await import("@pithy-sh/basin/src/materialize/catalog");
    return createCatalogWriter({ accountId: entry?.accountId ?? "", bucket: entry?.bucket ?? "", token, ...fetch });
  };
  const now = options.now ?? (() => new Date());
  const credential = options.credential ?? "session";
  return translated(
    async () => {
      const parsed = validateRows(table, group.rows);
      const timeField = table.columns.find((column) => column.column === table.timeColumn)?.field ?? "";
      const cutoff = now().getTime() - table.maxLateness;
      const timeOf = (index: number) => (parsed[index]?.[timeField] as Date | undefined)?.getTime() ?? 0;
      const old = group.rows.filter((_, index) => timeOf(index) < cutoff);
      const live = group.rows.filter((_, index) => timeOf(index) >= cutoff);
      const token = local === undefined ? await options.token() : local.token;
      const inserted =
        live.length === 0 ? 0 : (await insertRows(table, newest, live, { token, ...fetch }, now())).committed;
      if (old.length === 0) return { ...base, written: inserted, backfilled: 0 };
      const backfilled = await translated(
        async () =>
          runBackfill({ versions, writer: await writerFor(token), now }, table, old, {
            append: rowKeyColumns(table) === undefined,
          }).catch((error: unknown) => {
            throw noTableYet(error, table.name, inserted, newest.stream === "stable") ?? error;
          }),
        "sync",
        credential,
      ).catch((error: unknown) => {
        throw withPosted(error, inserted);
      });
      return { ...base, written: inserted + backfilled.rowsWritten, backfilled: backfilled.rowsWritten };
    },
    "seed",
    credential,
  );
}

/**
 * A backfill refused because the newest version has no table yet, as the seed's own refusal: a sink creates its table
 * with its first commit. Rows this seed posted make that commit, so a rerun after they land gets past it. Without them,
 * a stable stream's table appears once the sink commits the marker row `sync()` sent when it minted the version; a
 * version minted before markers, or a fixed stream, which gets none, waits for a recent row. `undefined` for any other
 * failure.
 */
function noTableYet(error: unknown, table: string, posted: number, stable: boolean): PithyError | undefined {
  if (!isBasinError(error) || error.kind !== "refused" || !isBasinError(error.cause)) return undefined;
  if (error.cause.kind !== "not_found") return undefined;
  const action =
    posted > 0
      ? "Seed again once the recent rows this seed posted have landed, about two minutes on Cloudflare's measured timing."
      : stable
        ? "Seed again once the marker row the sync sent has landed, about two minutes on Cloudflare's measured timing. A version synced before markers has none: send a recent row first, in the group or through the app."
        : "This table's fixed stream gets no marker row: send a recent row first, in the group or through the app, then seed again once it has landed.";
  return new PreconditionFailedError(
    {
      message: `${table} has no storage on Basin yet, so its older rows cannot go into their own days.`,
      action,
      detail: error.message,
    },
    { cause: error },
  );
}

/**
 * A backfill failure that says how many newer rows the stream already took, since those are posted again by the rerun
 * the failure asks for.
 */
function withPosted(error: unknown, posted: number): unknown {
  if (posted === 0 || !(error instanceof PithyError)) return error;
  const rows = posted === 1 ? "1 newer row was" : `${posted} newer rows were`;
  return new PithyError(
    {
      ...error.payload,
      message: `${error.payload.message} ${rows} already posted to the stream, and a rerun posts them again.`,
    },
    { cause: error },
  );
}
