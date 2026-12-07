// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { z } from "zod";

/** An Iceberg `long`: a number, or a bigint once it passes 2^53 and was decoded losslessly. */
export const Long = z.union([z.number().int(), z.bigint()]);

/**
 * The snapshot summary property that marks a backfill's commit, set to `"true"` on each one, so a report of a sink's
 * last commit can tell it from the sink's own `append`.
 */
export const BACKFILL_SUMMARY = "basin.backfill";

/** One snapshot of an Iceberg table: when it was committed, and what kind of commit it was. */
export const IcebergSnapshot = z
  .looseObject({
    "snapshot-id": Long.describe("The snapshot's id."),
    "manifest-list": z.string().optional().describe("The Avro file listing the snapshot's manifests."),
    "timestamp-ms": Long.optional().describe("When the snapshot was committed, in ms since the epoch."),
    summary: z
      .looseObject({
        operation: z
          .string()
          .describe(
            "The kind of commit: append from a sink or a backfill, replace from compaction, overwrite or delete.",
          ),
        [BACKFILL_SUMMARY]: z.string().optional().describe('"true" on a commit a basin backfill made.'),
      })
      .optional()
      .describe("What the commit did: its operation, its counts, and any property its writer set."),
  })
  .describe("One snapshot.");
export type IcebergSnapshot = z.infer<typeof IcebergSnapshot>;
