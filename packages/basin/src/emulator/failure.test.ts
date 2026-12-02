// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinSqlError } from "kysely-basin/src/error";
import { describe, expect, it } from "vitest";
import { classifyFailure } from "../error";
import { engineFailure, failureBody, guardFailure, QueryRefused } from "./failure";

const refusal = (construct: string, message = `refused ${construct}`) => new BasinSqlError(message, { construct });

describe("guardFailure", () => {
  it("answers most refusals as Basin's feature guard: 400, 40003, invalid SQL", () => {
    const failure = guardFailure(refusal("UNNEST", "Basin SQL does not run UNNEST."));
    expect(failure).toEqual({ status: 400, code: 40003, message: "invalid SQL: Basin SQL does not run UNNEST." });
    expect(classifyFailure(failure.status, failure.message, failure.code)).toBe("guard");
  });

  it("answers what Basin's parser refuses as 400, 40004, invalid query", () => {
    for (const construct of ["placeholder", "FETCH", "TOP", "PERCENTILE_DISC", "FOR SYSTEM_TIME AS OF"]) {
      const failure = guardFailure(refusal(construct));
      expect(failure.status).toBe(400);
      expect(failure.code).toBe(40004);
      expect(classifyFailure(failure.status, failure.message, failure.code)).toBe("query");
    }
  });

  it("answers a missing table or namespace as Basin does, 404", () => {
    expect(guardFailure(refusal("information_schema"))).toMatchObject({ status: 404, code: 40010 });
    expect(guardFailure(refusal("SHOW TABLES without IN"))).toMatchObject({ status: 404, code: 40014 });
  });
});

describe("engineFailure", () => {
  it("answers a missing table as Basin's 404 40010, naming it with its namespace", () => {
    const failure = engineFailure(
      new Error('Catalog Error: Table with name page_views__ab does not exist!\nDid you mean "x"?'),
      'select * from "analytics"."page_views__ab"',
    );
    expect(failure).toEqual({
      status: 404,
      code: 40010,
      message: 'iceberg table not found "analytics.page_views__ab"',
    });
  });

  it("keeps a table name that was written without a namespace as it was written", () => {
    expect(
      engineFailure(new Error("Catalog Error: Table with name nope does not exist!"), "select 1 from nope"),
    ).toEqual({ status: 404, code: 40010, message: 'iceberg table not found "nope"' });
  });

  it("answers a missing namespace as Basin's 404 40014", () => {
    expect(
      engineFailure(
        new Error('Catalog Error: Table with name "nope.t" does not exist because schema "nope" does not exist.'),
        "select * from nope.t",
      ),
    ).toEqual({ status: 404, code: 40014, message: 'iceberg namespace not found "nope"' });
  });

  it("answers anything else the engine refuses as Basin's parser or planner: 400, 40004, its first line", () => {
    expect(engineFailure(new Error('Parser Error: syntax error at or near "selec"\n\nLINE 1'), "selec 1")).toEqual({
      status: 400,
      code: 40004,
      message: 'invalid query: Parser Error: syntax error at or near "selec"',
    });
  });

  it("passes a refusal through as it is", () => {
    const refused = new QueryRefused({ status: 400, code: 40003, message: "invalid SQL: no" });
    expect(engineFailure(refused, "")).toBe(refused.failure);
  });
});

describe("failureBody", () => {
  it("is the envelope Basin answers a failure with", () => {
    expect(failureBody({ status: 400, code: 40003, message: "invalid SQL: no" })).toEqual({
      result: null,
      success: false,
      errors: [{ code: 40003, message: "invalid SQL: no" }],
      messages: ["[40003] invalid SQL: no"],
    });
  });
});
