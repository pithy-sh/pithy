// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { BasinError, classifyFailure } from "./error";
import { sqlFailures } from "./testing/probe";

function classify(failure: { status: number; body: { errors: readonly { code: number; message: string }[] } }) {
  const [first] = failure.body.errors;
  return classifyFailure(failure.status, first?.message ?? "", first?.code);
}

describe("classifyFailure", () => {
  it("reads `invalid query:` as the parser or planner, though Basin sends 40004 for it", () => {
    expect(classify(sqlFailures.parser)).toBe("query");
    expect(classify(sqlFailures.unknownColumn)).toBe("query");
    expect(classify(sqlFailures.placeholder)).toBe("query");
    expect(classify(sqlFailures.existsHaving)).toBe("query");
    expect(classify(sqlFailures.multipleSpecs)).toBe("query");
  });

  it("reads `invalid SQL:` as the feature guard, though Basin sends 40003 for it", () => {
    expect(classify(sqlFailures.namedWindow)).toBe("guard");
    expect(classify(sqlFailures.noTable)).toBe("guard");
  });

  it("reads a 404 as not found", () => {
    expect(classify(sqlFailures.tableMissing)).toBe("not_found");
    expect(classify(sqlFailures.namespaceMissing)).toBe("not_found");
  });

  it("never classifies on the code alone: the documented meanings of 40003 and 40004 are swapped live", () => {
    expect(classifyFailure(400, "invalid query: sql parser error", 40003)).toBe("query");
    expect(classifyFailure(400, "invalid SQL: unsupported feature", 40004)).toBe("guard");
    expect(classifyFailure(400, "something new", 40004)).toBe("rejected");
  });

  it("reads 80001 and any 5xx as an edge failure, the one kind worth retrying", () => {
    expect(classify(sqlFailures.edge)).toBe("edge");
    expect(classifyFailure(400, "edge", 80001)).toBe("edge");
    expect(classifyFailure(503, "unavailable")).toBe("edge");
  });

  it("reads a 429 as a rate limit, whatever its message", () => {
    expect(classifyFailure(429, "Rate limit exceeded: too many commits to this table or view")).toBe("rate_limited");
    expect(classifyFailure(429, "")).toBe("rate_limited");
  });

  it("reads 401 and 403 as a refused token", () => {
    expect(classifyFailure(401, "Authentication error")).toBe("auth");
    expect(classifyFailure(403, "Unauthorized to access requested resource", 9109)).toBe("auth");
  });
});

describe("BasinError", () => {
  it("is retryable only as an edge failure or a rate limit", () => {
    expect(new BasinError("edge", "x").retryable).toBe(true);
    expect(new BasinError("rate_limited", "x").retryable).toBe(true);
    expect(new BasinError("query", "x").retryable).toBe(false);
    expect(new BasinError("conflict", "x").retryable).toBe(false);
  });

  it("takes an explicit answer to whether a retry can succeed over the one its kind gives", () => {
    expect(new BasinError("conflict", "x", { retryable: true }).retryable).toBe(true);
    expect(new BasinError("edge", "x", { retryable: false }).retryable).toBe(false);
  });

  it("keeps what it was given", () => {
    const cause = new Error("under");
    const error = new BasinError("query", "failed", { status: 400, code: 40004, sql: "select", requestId: "r", cause });
    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({
      name: "BasinError",
      kind: "query",
      status: 400,
      code: 40004,
      sql: "select",
      requestId: "r",
    });
    expect(error.cause).toBe(cause);
    expect(error.partial).toBeUndefined();
    expect(error.retryAfterMs).toBeUndefined();
    expect(error.mayHaveLanded).toBe(false);
  });

  it("carries that a commit may have landed", () => {
    expect(new BasinError("edge", "no answer", { status: 500, mayHaveLanded: true }).mayHaveLanded).toBe(true);
  });

  it("carries the wait a rate limit asked for", () => {
    expect(new BasinError("rate_limited", "slow down", { status: 429, retryAfterMs: 2000 }).retryAfterMs).toBe(2000);
  });

  it("carries where a split insert stood when one of its requests failed", () => {
    const partial = { committed: [{ id: 1 }], unknown: [{ id: 2 }], notSent: [{ id: 3 }] };
    expect(new BasinError("network", "lost", { partial }).partial).toBe(partial);
  });

  it("keeps the rows of a split insert out of its own enumerable fields, which a log line copies", () => {
    const partial = { committed: [{ email: "a@example.com" }], unknown: [], notSent: [{ email: "b@example.com" }] };
    const error = new BasinError("edge", "failed", { status: 502, partial });
    expect(Object.keys(error)).not.toContain("partial");
    expect(JSON.stringify(Object.entries(error))).not.toContain("example.com");
    expect(error.partial).toBe(partial);
  });
});
