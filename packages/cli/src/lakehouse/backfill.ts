// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { ValidationError } from "@pithy-sh/core/src/error/pithyError";
import { capabilityLoadError } from "../capabilities/loadFailure";
import { emptyPlan, type Plan } from "../plan/plan";
import { kitImport } from "../project/kitResolve";
import { formatDone } from "../terminal/output";
import type { ComposedLakehouse } from "./project";

type LakehouseBackfillModule = typeof import("@pithy-sh/lakehouse/src/provision/backfill");
type LakehouseDefinition = import("@pithy-sh/lakehouse/src/define/lakehouse").LakehouseDefinition;
type LakehouseBackfillReport = import("@pithy-sh/lakehouse/src/provision/backfill").LakehouseBackfillReport;

/** `@pithy-sh/lakehouse`'s backfill, from the project's own install. */
export async function loadBackfill(projectDir: string): Promise<LakehouseBackfillModule> {
  try {
    return await kitImport<LakehouseBackfillModule>(projectDir, "@pithy-sh/lakehouse/src/provision/backfill");
  } catch (error) {
    throw await capabilityLoadError("lakehouse", "@pithy-sh/lakehouse", error, projectDir);
  }
}

/**
 * The rows of an NDJSON file: one JSON object per line, blank lines skipped. A line that does not parse is refused by
 * its number, before anything is sent.
 */
export function parseNdjson(text: string, file: string): unknown[] {
  const rows: unknown[] = [];
  text.split(/\r?\n/).forEach((line, index) => {
    if (line.trim() === "") return;
    try {
      rows.push(JSON.parse(line) as unknown);
    } catch {
      throw new ValidationError({
        message: `Line ${index + 1} of ${file} is not JSON.`,
        action: "Write one JSON object per line, timestamps as ISO strings.",
      });
    }
  });
  return rows;
}

/** The rows of the NDJSON file at `file`, read from the project root. */
export async function readNdjson(projectDir: string, file: string): Promise<unknown[]> {
  let text: string;
  try {
    text = await readFile(resolve(projectDir, file), "utf8");
  } catch {
    throw new ValidationError({ message: `${file} cannot be read.`, action: "Pass an NDJSON file with --file." });
  }
  return parseNdjson(text, file);
}

/**
 * The one composed lakehouse declaring `table`, narrowed to `lakehouse` when it is named. None, or two without a
 * name, is refused.
 */
export function lakehouseHolding(
  lakehouses: ReadonlyMap<string, ComposedLakehouse>,
  table: string,
  lakehouse: string | undefined,
): LakehouseDefinition {
  const holding = [...lakehouses.values()].filter(
    ({ definition }) =>
      (lakehouse === undefined || definition.name === lakehouse) &&
      definition.tables.some((candidate) => candidate.name === table),
  );
  const [only] = holding;
  if (only !== undefined && holding.length === 1) return only.definition;
  throw new ValidationError(
    holding.length === 0
      ? {
          message: `No lakehouse${lakehouse === undefined ? "" : ` named ${lakehouse}`} declares a table ${table}.`,
          action: "Name a table as defineTable names it, in a lakehouse a Worker composes.",
        }
      : {
          message: `${holding.map(({ definition }) => definition.name).join(" and ")} both declare a table ${table}.`,
          action: "Name the lakehouse with --lakehouse.",
        },
  );
}

/**
 * What a backfill's dry run would write: one row count per day, into the newest version, and a note for each older
 * version's day that would lose the rows a written key names.
 */
export function backfillPlan(report: LakehouseBackfillReport): Plan {
  return {
    ...emptyPlan(),
    data: report.days.map((day) => ({
      store: "lakehouse",
      target: `${report.version}, ${day.day}`,
      count: day.rows,
      action: "write",
    })),
    notes: [
      "Each day is one commit into the newest version. On a keyed table it replaces that day's rows carrying a written key, which the dry run does not count. Each older version's day that would lose rows takes one commit more, and has a note of its own.",
      ...report.days.flatMap((day) =>
        day.olderVersions.map(
          (older) =>
            `${older.tableName}, ${day.day}: ${older.rows} row(s) under a written key would go, so every read sees one copy.`,
        ),
      ),
    ],
  };
}

/** The report as a person reads it. */
export function renderBackfill(report: LakehouseBackfillReport): string {
  const total = report.days.reduce((sum, day) => sum + day.rows, 0);
  const lines = [
    `${report.lakehouse}.${report.table} → ${report.version}: ${total} row(s) over ${report.days.length} day(s).`,
  ];
  for (const day of report.days) {
    const replaced = day.replacedRows === 0 ? "" : `, ${day.replacedRows} replaced`;
    const superseded = day.supersededRows === 0 ? "" : `, ${day.supersededRows} kept out by a newer copy`;
    const older =
      day.olderRows === 0 ? "" : `, ${day.olderRows} ${report.dryRun ? "to replace" : "replaced"} in older versions`;
    lines.push(`  ${day.day}  ${day.rows} row(s)${replaced}${superseded}${older}.`);
  }
  if (report.duplicates > 0) lines.push(`${report.duplicates} repeated key(s) kept once.`);
  lines.push(report.dryRun ? "Dry run. Nothing written." : formatDone());
  return `${lines.join("\n")}\n`;
}
