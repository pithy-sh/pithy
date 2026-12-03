// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { defineMaterialization, type Materialization } from "@pithy-sh/basin/src/materialize/materialize";
import type { Table } from "@pithy-sh/basin/src/table/define";
import type { Kysely } from "kysely";
import { z } from "zod";
import type { SavedQueryRecord } from "../data/records";
import { type AnyTables, compileSpec } from "../queries/compile";
import type { ParameterValue } from "../queries/parameters";
import type { ScheduleWindow } from "./cadence";

/** `daily-pages` → `scheduledDailyPages`: a saved query's name as a materialization names it. */
export function materializationName(queryName: string): string {
  return `scheduled-${queryName}`.replace(/-([a-z0-9])/g, (_match, letter: string) => letter.toUpperCase());
}

/**
 * A saved query as `materialize()` runs it for one schedule's window: its spec compiled with the run's values, bound
 * already, and the window replacing one tenant's rows in the target. The parameters are bound before this is built,
 * so the materialization takes none of its own.
 */
export function scheduledMaterialization(options: {
  readonly record: SavedQueryRecord;
  readonly source: Table;
  readonly values: Readonly<Record<string, ParameterValue>>;
  readonly window: ScheduleWindow;
  readonly tenant: string;
}): Materialization {
  const { record, values, window, tenant } = options;
  return defineMaterialization({
    name: materializationName(record.name),
    tables: [options.source],
    params: z.object({}).describe("None: a scheduled run's values are bound from the schedule before it starts."),
    window: () => ({ from: window.start, to: window.end, tenant }),
    query: (db) => compileSpec(db as unknown as Kysely<AnyTables>, record.query, values),
  });
}
