// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { z } from "zod";
import { isLakehouseDefinition, type LakehouseDefinition } from "../define/lakehouse";

/** The ad-hoc cap's default: one GiB scanned. */
export const DEFAULT_MAX_ADHOC_BYTES = 1024 ** 3;

/** The `queries` block: the saved-query registry, its routes, and the ad-hoc path. */
export const SavedQueriesConfig = z
  .object({
    lakehouse: z
      .string()
      .min(1)
      .describe(
        "The lakehouse saved queries read, by name. Its tables must include queryRuns, the run log every run appends to.",
      ),
    authorPower: z
      .string()
      .min(1)
      .describe(
        "The power that lets a caller save, change and delete queries, and run ad-hoc ones. Your role catalog must declare it.",
      ),
    maxAdHocBytes: z
      .int()
      .min(1)
      .default(DEFAULT_MAX_ADHOC_BYTES)
      .describe("The most bytes an ad-hoc query may scan, by its EXPLAIN estimate. One GiB by default."),
    basePath: z
      .string()
      .regex(/^\/[a-z0-9/-]*[a-z0-9]$/)
      .default("/lakehouse")
      .describe("Where the saved-query routes mount. `/lakehouse` by default."),
  })
  .describe("Saved queries: named, typed, power-gated queries callable over REST, and an ad-hoc path beside them.");
export type SavedQueriesConfig = z.output<typeof SavedQueriesConfig>;

/** The `lakehouse({ … })` block of a Worker's `pithy.config.ts`. */
export const LakehouseConfig = z
  .object({
    lakehouses: z
      .array(
        z
          .custom<LakehouseDefinition>(isLakehouseDefinition, "Expected a lakehouse from defineLakehouse().")
          .describe("One lakehouse, from defineLakehouse()."),
      )
      .default([])
      .describe("The lakehouses this Worker reads and writes, each served on c.var.lakehouse.<name>."),
    lock: z
      .unknown()
      .optional()
      .describe(
        'The committed lakehouse.lock.json, imported with `with { type: "json" }`. `pithy lakehouse sync` writes it. Absent, every lakehouse answers lakehouse/not_synced.',
      ),
    queries: SavedQueriesConfig.optional().describe(
      "Turn on saved queries. Absent, the capability mounts no route and needs no D1.",
    ),
  })
  .describe("The lakehouse capability's configuration.");
export type LakehouseConfig = z.output<typeof LakehouseConfig>;
