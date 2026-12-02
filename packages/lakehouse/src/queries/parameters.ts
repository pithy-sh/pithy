// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { ForbiddenError } from "@pithy-sh/core/src/error/pithyError";
import { z } from "zod";
import { LakehouseInvalidArgumentsError } from "../error/errors";
import {
  MAX_STRING_ARGUMENT,
  type ParameterDeclaration,
  type ParameterDeclarations,
  type ParameterType,
} from "./declarations";

/** A value a run binds to a parameter. */
export type ParameterValue = string | number | boolean | Date;

/** Who runs a query, as a caller-bound parameter reads it. */
export interface ParameterCaller {
  /** The id a caller-bound parameter takes: the signed-in person's user id, or an agent's id when it acts for no one. */
  readonly id: string;
  /** The organization the request acts for, or null when none is in force. */
  readonly organizationId: string | null;
}

function valueSchema(declaration: ParameterDeclaration): z.ZodType<ParameterValue> {
  switch (declaration.type) {
    case "string":
      return z.string().max(MAX_STRING_ARGUMENT);
    case "integer":
      return z.int();
    case "number":
      return z.number();
    case "boolean":
      return z.boolean();
    case "timestamp":
      return z.iso.datetime({ offset: true }).transform((value) => new Date(value));
  }
}

/** The Zod object a run validates its arguments against: one described field per declared parameter, nothing else. */
export function parameterObject(
  declarations: ParameterDeclarations,
): z.ZodObject<Record<string, z.ZodType<ParameterValue>>> {
  const shape: Record<string, z.ZodType<ParameterValue>> = {};
  for (const [name, declaration] of Object.entries(declarations)) {
    shape[name] = valueSchema(declaration).describe(declaration.description);
  }
  return z.object(shape).strict().describe("A saved query's arguments.");
}

function plainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * A run's arguments, validated: the body's values for the parameters a caller supplies, and the caller's own for the
 * ones bound from it. A body that sets a caller-bound parameter is refused, whatever value it sends, since the guard
 * proves a tenant filter exists and only the binding proves it is the caller's.
 */
export function bindArguments(
  declarations: ParameterDeclarations,
  body: unknown,
  caller: ParameterCaller,
): Record<string, ParameterValue> {
  if (!plainObject(body)) {
    throw new LakehouseInvalidArgumentsError({
      message: "Send the arguments as one JSON object, keyed by parameter name.",
      detail: `arguments were a ${Array.isArray(body) ? "list" : typeof body}`,
    });
  }
  const merged: Record<string, unknown> = { ...body };
  for (const [name, declaration] of Object.entries(declarations)) {
    if (declaration.bind === undefined) continue;
    if (Object.hasOwn(body, name)) {
      throw new LakehouseInvalidArgumentsError({
        message: `${name} is bound from the caller. Leave it out of the request.`,
        detail: `the request body set caller-bound parameter ${name}`,
      });
    }
    if (declaration.bind === "caller") {
      merged[name] = caller.id;
    } else if (caller.organizationId === null) {
      throw new ForbiddenError({
        message: "No organization is in force.",
        detail: `parameter ${name} is bound to the acting organization, and caller ${caller.id} acts for none`,
      });
    } else {
      merged[name] = caller.organizationId;
    }
  }
  const parsed = parameterObject(declarations).safeParse(merged);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.length ? issue.path.join(".") : "the arguments";
    throw new LakehouseInvalidArgumentsError({
      message: `${where}: ${issue?.message ?? "not valid"}.`,
      detail: parsed.error.issues.map((each) => `${each.path.join(".")}: ${each.message}`).join("; "),
    });
  }
  return parsed.data;
}

const SAMPLES: Readonly<Record<ParameterType, ParameterValue>> = {
  string: "sample",
  integer: 0,
  number: 0,
  boolean: false,
  timestamp: new Date(0),
};

/** A value of its type for every parameter, caller-bound ones included: what a query is compiled with to check it. */
export function sampleArguments(declarations: ParameterDeclarations): Record<string, ParameterValue> {
  return Object.fromEntries(Object.entries(declarations).map(([name, { type }]) => [name, SAMPLES[type]]));
}
