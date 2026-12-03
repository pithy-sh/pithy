// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Fetch } from "@pithy-sh/basin/src/rest/http";
import type { Table } from "@pithy-sh/basin/src/table/define";
import { insertRows } from "@pithy-sh/basin/src/write/insert";
import type { LakehouseSeedGroup } from "@pithy-sh/core/src/seed/seed";
import type { LakehouseCapability } from "../capability";
import type { LakehouseDefinition } from "../define/lakehouse";
import { LakehouseInvalidConfigError } from "../error/errors";
import { translated } from "../error/wrap";
import { lockEntry, streamTakes } from "../lock/lockfile";
import { type DevOrigin, fetchLocalVersions, localLakehouseBucket } from "../runtime/devOrigin";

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
  /** Rows the stream accepted, or 0 when the environment has no synced version of the table's current schema. */
  readonly written: number;
  /** Why nothing was written, when nothing was. */
  readonly skipped?: "not_synced";
}

/**
 * Write one seed group into a synced environment: every row validated against the table's Zod object, then posted to
 * the newest version's stream over HTTP with the token `token` resolves. An environment the lockfile has no version of the table in is
 * skipped and says so, never written somewhere else, and so is one whose newest version predates a change to the Zod
 * object, since that stream takes the old schema. A group naming a lakehouse or table the Worker does not compose
 * is refused.
 */
export async function writeLakehouseSeed(
  group: LakehouseSeedGroup,
  options: {
    readonly capability: Pick<LakehouseCapability, "lakehouseConfig">;
    readonly env: string;
    /** The credential rows are posted with, asked for only when there is something to post. */
    readonly token: () => Promise<string>;
    readonly fetch?: Fetch;
    readonly now?: () => Date;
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
  const versions =
    local === undefined
      ? lockEntry(options.capability.lakehouseConfig.lock, options.env, definition.name)?.versions
      : await fetchLocalVersions(local, localLakehouseBucket(definition.name), options.fetch);
  const newest = versions?.tables[table.name]?.versions.at(-1);
  const base = { lakehouse: definition.name, table: table.name, rows: group.rows.length };
  if (newest === undefined || newest.endpoint === null || !streamTakes(newest, table.fields)) {
    return { ...base, written: 0, skipped: "not_synced" };
  }
  const result = await translated(async () =>
    insertRows(
      table,
      newest,
      group.rows,
      {
        token: local === undefined ? await options.token() : local.token,
        ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
      },
      options.now?.() ?? new Date(),
    ),
  );
  return { ...base, written: result.committed };
}
