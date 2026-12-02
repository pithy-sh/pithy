// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { CamelCasePlugin } from "kysely";
import { BasinError } from "../error";

/** Kysely's own mapping, so a column the table model names is the column `CamelCasePlugin` writes. */
class CaseMapper extends CamelCasePlugin {
  toSnake(name: string): string {
    return this.snakeCase(name);
  }

  toCamel(name: string): string {
    return this.camelCase(name);
  }
}

const mapper = new CaseMapper();

/** camelCase to snake_case, exactly as `CamelCasePlugin` maps it. */
export function toSnakeCase(name: string): string {
  return mapper.toSnake(name);
}

/** snake_case to camelCase, exactly as `CamelCasePlugin` maps it. */
export function toCamelCase(name: string): string {
  return mapper.toCamel(name);
}

/** The hidden column every sink-created table carries: when the stream took the row. */
export const INGEST_COLUMN = "__ingest_ts";

/** The name the typed surface gives {@link INGEST_COLUMN}, which `CamelCasePlugin` cannot map back. */
export const INGEST_FIELD = "ingestTs";

const CAMEL = /^[a-z][a-zA-Z0-9]*$/;

/**
 * The snake_case column for a camelCase field, refusing a name whose mapping does not round-trip.
 *
 * The mapping is fixed, with no flag: `occurredAt` is `occurred_at`. A name that would come back from
 * the table as something else, such as `utmSOURCE`, is refused here rather than read back wrong.
 */
export function columnFor(field: string, where: string): string {
  if (!CAMEL.test(field)) {
    throw new BasinError("invalid_table", `${where}: "${field}" is not a camelCase field name.`);
  }
  if (field === INGEST_FIELD) {
    throw new BasinError(
      "invalid_table",
      `${where}: "${INGEST_FIELD}" is reserved for the ingest time every table carries.`,
    );
  }
  const column = toSnakeCase(field);
  if (toCamelCase(column) !== field) {
    throw new BasinError(
      "invalid_table",
      `${where}: "${field}" maps to ${column}, which maps back to ${toCamelCase(column)}. Rename it.`,
    );
  }
  return column;
}
