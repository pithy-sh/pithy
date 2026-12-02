// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError } from "../error";

/** How long a version table Basin reported missing is left out of reads before it is tried again. */
export const MISSING_TTL_MS = 60_000;

/**
 * Version tables Basin has said do not exist, each remembered for {@link MISSING_TTL_MS}.
 *
 * A sink creates its table with the first rows, a minute or two after they are sent, so a version
 * `sync()` just minted has no table yet. Reads leave it out until then.
 */
export class MissingTables {
  readonly #until = new Map<string, number>();
  readonly #now: () => number;

  constructor(now: () => number = () => Date.now()) {
    this.#now = now;
  }

  has(table: string): boolean {
    const until = this.#until.get(table);
    if (until === undefined) return false;
    if (until > this.#now()) return true;
    this.#until.delete(table);
    return false;
  }

  add(table: string): void {
    this.#until.set(table, this.#now() + MISSING_TTL_MS);
  }
}

/** The table a Basin `iceberg table not found "ns.table"` failure names, without its namespace. */
export function missingTableOf(error: unknown): string | undefined {
  if (!(error instanceof BasinError) || error.kind !== "not_found") return undefined;
  const match = /iceberg table not found "(?:[^".]+\.)?([^"]+)"/.exec(error.message);
  return match?.[1];
}
