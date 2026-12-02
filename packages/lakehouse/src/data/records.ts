// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { SQLiteDate, sqliteJson } from "@pithy-sh/core/src/data/codecs";
import { z } from "zod";
import { ParameterDeclarations } from "../queries/declarations";
import { QuerySpec } from "../queries/spec";
import { PrincipalKind, QueryName, type QueryPrincipal } from "./identity";

/** One saved query: the row in `pithy_lakehouse_saved_queries`. */
export const SavedQueryRecord = z
  .object({
    name: QueryName.describe("The query's name and the primary key: the address it is run by."),
    purpose: z.string().describe("What the query is for, in a sentence. An agent reads it to choose the query."),
    power: z.string().describe("The power a caller's role must hold to run the query. Declared in the role catalog."),
    query: sqliteJson(QuerySpec).describe("The query as data, stored as JSON."),
    parameters: sqliteJson(ParameterDeclarations).describe("The parameters it takes, stored as JSON."),
    maxBytesScanned: z
      .int()
      .nullable()
      .describe("The ceiling on bytes one run may scan, checked against an estimate before it runs. Null for none."),
    createdByKind: PrincipalKind.describe("Whether a person or an agent saved it."),
    createdById: z.string().describe("Who saved it: a person's user id, or an agent's id."),
    createdOnBehalfOf: z
      .string()
      .nullable()
      .describe("For an agent, the signed-in person it saved the query for. Null for a person."),
    createdAt: SQLiteDate.describe("When the query was first saved."),
    updatedAt: SQLiteDate.describe("When the query last changed."),
  })
  .describe("A saved lakehouse query: its name, purpose, required power, query, parameters and creator.");
export type SavedQueryRecord = z.output<typeof SavedQueryRecord>;

/** The record's creator, as a principal. */
export function creatorOf(record: SavedQueryRecord): QueryPrincipal {
  return { kind: record.createdByKind, id: record.createdById, onBehalfOf: record.createdOnBehalfOf };
}
