// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError } from "../error";
import type { StreamField } from "../pipelines/client";
import type { Table } from "../table/define";
import { toCamelCase } from "../table/naming";
import type { TableVersion } from "../versions/manifest";

function fieldPath(path: readonly string[]): string {
  return path.map(toCamelCase).join(".");
}

function requiredChanges(
  earlier: readonly StreamField[],
  next: readonly StreamField[],
  path: readonly string[],
): string[] {
  const found: string[] = [];
  for (const field of next) {
    const before = earlier.find((candidate) => candidate.name === field.name);
    const at = [...path, field.name];
    if (field.required && before === undefined) found.push(`adds the required field ${fieldPath(at)}`);
    else if (field.required && before !== undefined && !before.required)
      found.push(`makes the field ${fieldPath(at)} required`);
    else if (field.required && before?.required === true && before.type !== field.type)
      found.push(`changes the type of the required field ${fieldPath(at)}`);
    if (field.type === "struct" && before?.type === "struct")
      found.push(...requiredChanges(before.fields, field.fields, at));
  }
  return found;
}

/**
 * What a new version of a stable-stream table does that would drop rows from writers still on the earlier shape:
 * adding a required field, making one required, or changing the type of one that stays required, at the top level,
 * inside a struct, or within a variant that already existed. Old-shape rows keep arriving through the one stream
 * during the overlap and while writers deploy, and the new pipeline drops a row missing a required column, or whose
 * value does not cast to the column's new type. Removing or relaxing a field is allowed.
 */
export function shapeChanges(earlier: TableVersion, table: Table): string[] {
  const found = requiredChanges(earlier.fields, table.fields, []);
  const flagged = new Set(
    table.fields
      .filter((field) => field.required)
      .filter((field) => earlier.fields.find((candidate) => candidate.name === field.name)?.required !== true)
      .map((field) => field.name),
  );
  const variants = table.discriminator?.variants ?? [];
  const before = earlier.variants;
  if (before !== undefined && table.discriminator?.column === before.column) {
    for (const variant of variants) {
      const had = before.required[variant.value];
      if (had === undefined) continue;
      for (const column of variant.required) {
        if (flagged.has(column)) continue;
        if (had.includes(column)) {
          const was = earlier.fields.find((field) => field.name === column);
          const now = table.fields.find((field) => field.name === column);
          if (was !== undefined && now !== undefined && !now.required && was.type !== now.type)
            found.push(`changes the type of the field ${toCamelCase(column)} required in the ${variant.value} variant`);
          continue;
        }
        const exists = earlier.fields.some((field) => field.name === column);
        found.push(
          exists
            ? `makes the field ${toCamelCase(column)} required in the ${variant.value} variant`
            : `adds the required field ${toCamelCase(column)} to the ${variant.value} variant`,
        );
      }
    }
  }
  return found;
}

/** Refuse a stable-stream version that {@link shapeChanges} finds a change in, naming the field. */
export function assertShape(earlier: TableVersion, table: Table): void {
  const [change] = shapeChanges(earlier, table);
  if (change === undefined) return;
  throw new BasinError(
    "refused",
    `${table.name}: this version ${change}. Writers on the earlier shape keep sending through the stable stream, and its new pipeline would drop their rows. Add the field as .nullable(), sync until the cutover is done, then deploy the writers.`,
  );
}
