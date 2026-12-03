// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Table } from "@pithy-sh/basin/src/table/define";
import { LakehouseInvalidQueryError } from "../error/errors";
import type { ParameterDeclarations } from "./declarations";
import { type QuerySpec, selectedName } from "./spec";

function refuse(message: string, detail: string): never {
  throw new LakehouseInvalidQueryError({ message, detail });
}

/**
 * Hold a query to the lakehouse it runs on and the parameters it declares: the table exists, every column is one of
 * its fields, every parameter a filter names is declared, every returned name is unique, every ordering key is
 * returned, and a query that aggregates groups every column it returns plainly.
 */
export function checkSpec(spec: QuerySpec, tables: readonly Table[], parameters: ParameterDeclarations): Table {
  const table = tables.find((candidate) => candidate.name === spec.from);
  if (table === undefined) {
    refuse(
      `This lakehouse has no table named ${spec.from}.`,
      `tables: ${tables.map((candidate) => candidate.name).join(", ")}`,
    );
  }
  const columns = new Set(table.columns.map((column) => column.field));
  const column = (name: string, where: string) => {
    if (!columns.has(name)) refuse(`${table.name} has no column named ${name}.`, `${where} names ${name}`);
  };

  const declared = (param: string, where: string) => {
    if (!Object.hasOwn(parameters, param)) {
      refuse(`The query names ${param}, which it does not declare.`, `undeclared parameter ${param}: ${where}`);
    }
  };

  const names = new Set<string>();
  for (const selection of spec.select) {
    if (selection.kind === "column") column(selection.column, "select");
    else if (selection.kind === "parameter") declared(selection.param, `${selection.as} returns ${selection.param}`);
    else if (selection.column !== undefined) column(selection.column, `${selection.fn}`);
    else if (selection.fn !== "count") refuse(`${selection.fn} needs a column.`, `${selection.as} has no column`);
    const name = selectedName(selection);
    if (names.has(name)) refuse(`Two selections are both named ${name}.`, `duplicate name ${name}`);
    names.add(name);
  }
  for (const condition of spec.where) {
    column(condition.column, "where");
    if (!Object.hasOwn(parameters, condition.value.param)) {
      refuse(
        `The filter on ${condition.column} names ${condition.value.param}, which the query does not declare.`,
        `undeclared parameter ${condition.value.param}`,
      );
    }
  }
  for (const group of spec.groupBy) column(group, "groupBy");
  for (const ordering of spec.orderBy) {
    if (!names.has(ordering.by)) refuse(`The query orders by ${ordering.by}, which it does not return.`, ordering.by);
  }
  const aggregates = spec.select.some((selection) => selection.kind === "aggregate");
  if (aggregates || spec.groupBy.length > 0) {
    for (const selection of spec.select) {
      if (selection.kind === "column" && !spec.groupBy.includes(selection.column)) {
        refuse(
          `${selection.column} is returned beside an aggregate, so the query must group on it.`,
          `${selection.column} is not in groupBy`,
        );
      }
    }
  }
  return table;
}
