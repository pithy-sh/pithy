// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError } from "../error";
import type { StreamField, StreamType } from "../pipelines/client";
import type { Table } from "../table/define";
import { INGEST_COLUMN } from "../table/naming";

/** An Iceberg type: a primitive's name, or a list or struct object. */
export type IcebergType =
  | string
  | {
      readonly type: "list";
      readonly "element-id": number;
      readonly element: IcebergType;
      readonly "element-required": boolean;
    }
  | { readonly type: "struct"; readonly fields: readonly IcebergField[] };

/** One column of an Iceberg schema. */
export interface IcebergField {
  readonly id: number;
  readonly name: string;
  readonly required: boolean;
  readonly type: IcebergType;
}

/** What creating a table through the Iceberg REST catalog takes beyond its name. */
export interface IcebergTableSpec {
  readonly schema: { readonly type: "struct"; readonly "schema-id": 0; readonly fields: readonly IcebergField[] };
  readonly "partition-spec": {
    readonly "spec-id": 0;
    readonly fields: readonly {
      readonly "source-id": number;
      readonly "field-id": number;
      readonly name: string;
      readonly transform: "day";
    }[];
  };
  readonly "write-order": { readonly "order-id": 0; readonly fields: readonly [] };
  readonly properties: Readonly<Record<string, string>>;
}

/** The partition field id Iceberg starts at, which a table's first partition field takes. */
const FIRST_PARTITION_FIELD_ID = 1000;

/**
 * Each stream type as the Iceberg type a sink gives it: a `json` value is held as its text, and a list
 * element is required, since a stream list holds no `null`.
 */
function icebergType(type: StreamType, nextId: () => number): IcebergType {
  switch (type.type) {
    case "string":
    case "json":
      return "string";
    case "int32":
      return "int";
    case "int64":
      return "long";
    case "float32":
      return "float";
    case "float64":
      return "double";
    case "bool":
      return "boolean";
    case "timestamp":
      return "timestamp";
    case "binary":
      return "binary";
    case "list": {
      const id = nextId();
      return { type: "list", "element-id": id, element: icebergType(type.items, nextId), "element-required": true };
    }
    case "struct":
      return { type: "struct", fields: type.fields.map((field) => icebergField(field, nextId)) };
  }
}

function icebergField(field: StreamField, nextId: () => number): IcebergField {
  const id = nextId();
  return { id, name: field.name, required: field.required, type: icebergType(field, nextId) };
}

/**
 * The Iceberg table a derived table is created as: the hidden `__ingest_ts` first, as on every table a
 * sink makes, then each column, partitioned `day(<time column>)`. Field ids run from 1 in column order;
 * the catalog may assign its own, and a writer reads them back from the table it loads.
 */
export function derivedTableSpec(table: Table): IcebergTableSpec {
  if (!table.derived) {
    throw new BasinError("refused", `${table.name} is not derived. A sink creates its table with the first rows.`);
  }
  let last = 0;
  const nextId = () => {
    last += 1;
    return last;
  };
  const fields = [
    icebergField({ name: INGEST_COLUMN, type: "timestamp", required: true }, nextId),
    ...table.fields.map((field) => icebergField(field, nextId)),
  ];
  const time = fields.find((field) => field.name === table.timeColumn) as IcebergField;
  return {
    schema: { type: "struct", "schema-id": 0, fields },
    "partition-spec": {
      "spec-id": 0,
      fields: [
        {
          "source-id": time.id,
          "field-id": FIRST_PARTITION_FIELD_ID,
          name: `${table.timeColumn}_day`,
          transform: "day",
        },
      ],
    },
    "write-order": { "order-id": 0, fields: [] },
    properties: { "format-version": "2", "write.parquet.compression-codec": "snappy" },
  };
}
