// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { buildSnapshotUpdate } from "icebird/src/write/snapshot.js";
import { z } from "zod";
import { validate } from "../rest/http";

/** An Iceberg `long`: a number, or a bigint once it passes 2^53 and was decoded losslessly. */
const Long = z.union([z.number().int(), z.bigint()]);

/** One column of an Iceberg schema. */
const IcebergField = z
  .looseObject({
    id: z.number().int().describe("The field id, which data files carry and which never changes."),
    name: z.string().describe("The column's name."),
    required: z.boolean().describe("Whether every row holds a value."),
    type: z.unknown().describe("The Iceberg type: a name, or a list, map or struct object."),
  })
  .describe("One column of an Iceberg schema.");

/** The parts of an Iceberg table's metadata a commit is built from. Every other key is kept as it came. */
export const IcebergTableMetadata = z
  .looseObject({
    "format-version": z.number().int().describe("The Iceberg format version, 2 for a sink-created table."),
    "table-uuid": z.string().describe("The table's id, which every commit asserts."),
    location: z.string().describe("The table's base location, under which new files are written."),
    "current-schema-id": z.number().int().describe("The schema rows are written with."),
    schemas: z
      .array(
        z
          .looseObject({
            "schema-id": z.number().int().describe("The schema's id."),
            fields: z.array(IcebergField).describe("The schema's columns."),
          })
          .describe("One schema."),
      )
      .describe("Every schema the table has had."),
    "default-spec-id": z.number().int().describe("The partition spec new data is written with."),
    "partition-specs": z
      .array(
        z
          .looseObject({
            "spec-id": z.number().int().describe("The spec's id."),
            fields: z
              .array(
                z
                  .looseObject({
                    "source-id": z.number().int().describe("The field the partition value is derived from."),
                    name: z.string().describe("The partition field's name in a data file's partition tuple."),
                    transform: z.string().describe("How the value is derived, such as day."),
                  })
                  .describe("One partition field."),
              )
              .describe("The spec's partition fields."),
          })
          .describe("One partition spec."),
      )
      .describe("Every partition spec the table has had."),
    "current-snapshot-id": Long.nullable().optional().describe("The snapshot `main` points at, absent before any."),
    "last-sequence-number": Long.optional().describe("The sequence number of the newest snapshot."),
    snapshots: z
      .array(
        z
          .looseObject({
            "snapshot-id": Long.describe("The snapshot's id."),
            "manifest-list": z.string().optional().describe("The Avro file listing the snapshot's manifests."),
          })
          .describe("One snapshot."),
      )
      .optional()
      .describe("Every snapshot the table still has."),
    refs: z
      .record(
        z.string(),
        z
          .looseObject({ "snapshot-id": Long.describe("The snapshot the ref points at.") })
          .describe("One branch or tag."),
      )
      .optional()
      .describe("Branches and tags, by name. `main` is the one a commit asserts."),
    properties: z.record(z.string(), z.string()).optional().describe("The table's properties."),
  })
  .describe("An Iceberg table's metadata, as a commit needs it.");

/** Iceberg table metadata as icebird's write path takes it. */
export type IcebergTableMetadata = Parameters<typeof buildSnapshotUpdate>[0]["metadata"];

/** The S3 credentials Basin Catalog vends with a table, for R2 through its S3 API. */
export const StorageConfig = z
  .looseObject({
    "s3.endpoint": z.string().describe("R2's S3 endpoint for the account."),
    "s3.access-key-id": z.string().describe("The access key id. On Basin it is the token's id."),
    "s3.secret-access-key": z.string().describe("The secret key."),
    "s3.session-token": z.string().optional().describe("A session token, when the credentials are temporary."),
    "s3.region": z.string().optional().describe("The signing region, auto on R2."),
  })
  .describe("Storage credentials a table's load vends.");
export type StorageConfig = z.infer<typeof StorageConfig>;

/** A table loaded to be written: its metadata and the credentials to reach its files. */
export interface WritableTable {
  readonly metadata: IcebergTableMetadata;
  readonly storage: StorageConfig;
}

const LoadResponse = z
  .looseObject({
    metadata: IcebergTableMetadata,
    config: StorageConfig,
  })
  .describe("A table load, with its storage credentials.");

/**
 * Read a table load's body as a {@link WritableTable}, or throw `invalid_response`.
 *
 * Decode the body losslessly first: a sink's snapshot ids pass 2^53, and a commit asserting a rounded one
 * is refused every time.
 */
export function parseWritableTable(body: unknown, what: string): WritableTable {
  const parsed = validate(LoadResponse, body, 200, what);
  return { metadata: parsed.metadata as unknown as IcebergTableMetadata, storage: parsed.config };
}

/** The partition field a spec derives with `day(<column>)`, or `undefined` when it derives none. */
export function dayField(metadata: IcebergTableMetadata, specId: number, column: string): string | undefined {
  const spec = metadata["partition-specs"].find((candidate) => candidate["spec-id"] === specId);
  const source = metadata.schemas.flatMap((schema) => schema.fields).find((field) => field.name === column);
  if (spec === undefined || source === undefined) return undefined;
  return spec.fields.find((field) => field.transform === "day" && field["source-id"] === source.id)?.name;
}

/** The partition field a spec derives with `day(__ingest_ts)`, the one every sink-created table has. */
export function ingestDayField(metadata: IcebergTableMetadata, specId: number): string | undefined {
  return dayField(metadata, specId, "__ingest_ts");
}
