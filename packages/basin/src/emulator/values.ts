// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import {
  DuckDBArrayValue,
  DuckDBBlobValue,
  DuckDBDateValue,
  DuckDBDecimalValue,
  DuckDBListValue,
  DuckDBStructValue,
  DuckDBTimestampTZValue,
  DuckDBTimestampValue,
  type DuckDBType,
  DuckDBTypeId,
  type DuckDBValue,
} from "@duckdb/node-api";
import type { ColumnDescriptor } from "../sql/result";

/** Microseconds since the epoch as Basin writes a timestamp: six fraction digits and `Z`. */
export function formatMicros(micros: bigint): string {
  const millis = micros >= 0n ? micros / 1000n : -((-micros + 999n) / 1000n);
  const rest = micros - millis * 1000n;
  return `${new Date(Number(millis)).toISOString().slice(0, 23)}${rest.toString().padStart(3, "0")}Z`;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** How a timestamp is handed back: Basin's string, or a `Date` for the local Kysely leg. */
type Timestamps = (micros: bigint) => unknown;

function convert(value: DuckDBValue, timestamp: Timestamps): unknown {
  if (value === null) return null;
  if (typeof value === "bigint") return Number(value);
  if (typeof value !== "object") return value;
  if (value instanceof DuckDBTimestampValue || value instanceof DuckDBTimestampTZValue) return timestamp(value.micros);
  if (value instanceof DuckDBDateValue) return value.toString();
  if (value instanceof DuckDBDecimalValue) return value.toDouble();
  if (value instanceof DuckDBBlobValue) return bytesToBase64(value.bytes);
  if (value instanceof DuckDBListValue || value instanceof DuckDBArrayValue)
    return value.items.map((item) => convert(item, timestamp));
  if (value instanceof DuckDBStructValue)
    return Object.fromEntries(Object.entries(value.entries).map(([key, item]) => [key, convert(item, timestamp)]));
  return value.toString();
}

function convertRow(row: Readonly<Record<string, DuckDBValue>>, timestamp: Timestamps): Record<string, unknown> {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, convert(value, timestamp)]));
}

/**
 * One DuckDB row in the JSON Basin SQL answers with: a timestamp as a string with microseconds and `Z`,
 * an int64 as a number, a struct as an object, a list as an array and binary as base64.
 */
export function basinRow(row: Readonly<Record<string, DuckDBValue>>): Record<string, unknown> {
  return convertRow(row, formatMicros);
}

/** One DuckDB row for the local Kysely leg: as {@link basinRow}, with each timestamp a `Date` read in UTC. */
export function localRow(row: Readonly<Record<string, DuckDBValue>>): Record<string, unknown> {
  return convertRow(row, (micros) => new Date(formatMicros(micros)));
}

const NAMES: Partial<Record<DuckDBTypeId, string>> = {
  [DuckDBTypeId.VARCHAR]: "string",
  [DuckDBTypeId.BOOLEAN]: "bool",
  [DuckDBTypeId.TINYINT]: "int8",
  [DuckDBTypeId.SMALLINT]: "int16",
  [DuckDBTypeId.INTEGER]: "int32",
  [DuckDBTypeId.BIGINT]: "int64",
  [DuckDBTypeId.HUGEINT]: "int64",
  [DuckDBTypeId.UTINYINT]: "uint8",
  [DuckDBTypeId.USMALLINT]: "uint16",
  [DuckDBTypeId.UINTEGER]: "uint32",
  [DuckDBTypeId.UBIGINT]: "uint64",
  [DuckDBTypeId.FLOAT]: "float32",
  [DuckDBTypeId.DOUBLE]: "float64",
  [DuckDBTypeId.DECIMAL]: "float64",
  [DuckDBTypeId.DATE]: "date32",
  [DuckDBTypeId.BLOB]: "binary",
  [DuckDBTypeId.LIST]: "list",
  [DuckDBTypeId.ARRAY]: "list",
  [DuckDBTypeId.STRUCT]: "struct",
};

/** A result column's descriptor, in Basin's shape. DuckDB does not say whether a result column can be null. */
export function columnDescriptor(type: DuckDBType): ColumnDescriptor {
  if (type.typeId === DuckDBTypeId.TIMESTAMP || type.typeId === DuckDBTypeId.TIMESTAMP_TZ) {
    return {
      type: {
        name: "timestamp",
        time_unit: "microsecond",
        time_zone: type.typeId === DuckDBTypeId.TIMESTAMP_TZ ? "UTC" : null,
      },
      nullable: true,
    };
  }
  return { type: { name: NAMES[type.typeId] ?? type.toString().toLowerCase() }, nullable: true };
}
