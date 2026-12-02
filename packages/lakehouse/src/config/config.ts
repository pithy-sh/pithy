// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { z } from "zod";
import { isLakehouseDefinition, type LakehouseDefinition } from "../define/lakehouse";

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
  })
  .describe("The lakehouse capability's configuration.");
export type LakehouseConfig = z.output<typeof LakehouseConfig>;
