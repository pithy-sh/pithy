// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Table } from "@pithy-sh/basin/src/table/define";
import type { SavedQueryRecord } from "../data/records";
import type { ScheduleArguments } from "../data/schedule";
import { LakehouseInvalidScheduleError } from "../error/errors";
import { bindArguments, type ParameterCaller, type ParameterValue } from "../queries/parameters";
import { selectedName } from "../queries/spec";
import type { ScheduleWindow } from "./cadence";

/** The timestamp parameters a run binds to its window. */
export interface WindowParameters {
  readonly from: string;
  readonly to: string;
}

/** The window parameters a schedule names by default. */
export const DEFAULT_WINDOW: WindowParameters = { from: "from", to: "to" };

function refuse(message: string, detail: string): never {
  throw new LakehouseInvalidScheduleError({ message, detail });
}

/**
 * The derived table a schedule writes, refused unless it is one the lakehouse declares with `derived: true` and a
 * `tenantField`: a schedule runs for one organization, so its run replaces that organization's rows and no other's.
 */
export function scheduleTarget(tables: readonly Table[], name: string): Table {
  const table = tables.find((candidate) => candidate.name === name);
  if (table === undefined || !table.derived) {
    const derived = tables.filter((candidate) => candidate.derived).map((candidate) => candidate.name);
    refuse(
      `${name} is not a derived table this lakehouse declares. A schedule writes only a table declared with derived: true.`,
      `derived tables: ${derived.join(", ") || "none"}`,
    );
  }
  if (table.tenantColumn === undefined) {
    refuse(
      `${name} has no tenantField. A schedule runs for one organization, so its target keeps each organization's rows apart.`,
      `${name} declares no tenantField`,
    );
  }
  return table;
}

/**
 * Hold a saved query to what a schedule needs of it: the window parameters are declared timestamps the caller
 * supplies, at least one parameter binds the organization, and every column the target requires is returned under
 * its name, with nothing returned the target does not have.
 */
export function checkScheduledQuery(record: SavedQueryRecord, target: Table, window: WindowParameters): void {
  if (window.from === window.to) refuse("The window's two parameters must differ.", `both are ${window.from}`);
  for (const name of [window.from, window.to]) {
    const declared = record.parameters[name];
    if (declared === undefined || declared.type !== "timestamp" || declared.bind !== undefined) {
      refuse(
        `${record.name} must declare ${name} as a timestamp parameter the caller supplies, for each run's window.`,
        `${name} is ${declared === undefined ? "not declared" : `a ${declared.type}${declared.bind === undefined ? "" : ` bound to ${declared.bind}`}`}`,
      );
    }
  }
  if (!Object.values(record.parameters).some((declared) => declared.bind === "organization")) {
    refuse(
      `${record.name} binds no parameter to the organization, so a run could not be held to its tenant.`,
      "no parameter declares bind: organization",
    );
  }
  const returned = new Set(record.query.select.map(selectedName));
  const fields = new Map(target.columns.map((column) => [column.field, column.stream.required]));
  const extra = [...returned].filter((name) => !fields.has(name));
  if (extra.length > 0) {
    refuse(
      `${record.name} returns ${extra.join(", ")}, which ${target.name} does not have.`,
      `extra: ${extra.join(", ")}`,
    );
  }
  const missing = [...fields].filter(([field, required]) => required && !returned.has(field)).map(([field]) => field);
  if (missing.length > 0) {
    refuse(
      `${target.name} requires ${missing.join(", ")}, which ${record.name} does not return.`,
      `missing: ${missing.join(", ")}`,
    );
  }
}

/**
 * The ceiling a schedule keeps: its own, which may lower the saved query's and never raise it. Null when neither
 * sets one.
 */
export function scheduleCeiling(record: SavedQueryRecord, requested: number | null | undefined): number | null {
  const own = requested ?? null;
  if (own !== null && record.maxBytesScanned !== null && own > record.maxBytesScanned) {
    refuse(
      `A schedule can lower ${record.name}'s ceiling of ${record.maxBytesScanned} bytes, never raise it.`,
      `requested ${own}`,
    );
  }
  return own;
}

/** The ceiling in force for a run: the lower of the saved query's and the schedule's, or null for none. */
export function effectiveCeiling(record: SavedQueryRecord, own: number | null): number | null {
  if (own === null) return record.maxBytesScanned;
  if (record.maxBytesScanned === null) return own;
  return Math.min(own, record.maxBytesScanned);
}

/**
 * A run's values: the schedule's fixed arguments, the window's two instants, and every caller-bound parameter from
 * the schedule — its owner for `caller`, its organization for `organization`. Validated by the same binder a run by
 * name uses, so a stored argument for a caller-bound parameter is refused, never used.
 */
export function runValues(
  record: SavedQueryRecord,
  window: WindowParameters,
  stored: ScheduleArguments,
  span: ScheduleWindow,
  caller: ParameterCaller,
): Record<string, ParameterValue> {
  for (const name of [window.from, window.to]) {
    if (Object.hasOwn(stored, name)) {
      refuse(`${name} is the window's. Each run fills it; leave it out of the arguments.`, `arguments set ${name}`);
    }
  }
  return bindArguments(
    record.parameters,
    { ...stored, [window.from]: span.start.toISOString(), [window.to]: span.end.toISOString() },
    caller,
  );
}
