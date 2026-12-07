// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError, type BasinErrorKind } from "@pithy-sh/basin/src/error";
import { NotFoundError, PithyError } from "@pithy-sh/core/src/error/pithyError";
import { createLogger } from "@pithy-sh/core/src/logger/logger";
import { serializeRecord } from "@pithy-sh/core/src/logger/record";
import { BasinSqlError } from "kysely-basin/src/error";
import { describe, expect, test } from "vitest";
import { isBasinError, isBasinSqlError, partialInsertOf, shielded, toLakehouseError, translated } from "./wrap";

function codeOf(error: unknown): string {
  return error instanceof PithyError ? error.payload.code : "not a PithyError";
}

describe("toLakehouseError", () => {
  const runtime: Record<BasinErrorKind, string> = {
    invalid_row: "lakehouse/invalid_row",
    guard: "lakehouse/query_refused",
    query: "lakehouse/query_refused",
    too_large: "lakehouse/query_refused",
    invalid_table: "lakehouse/invalid_config",
    refused: "lakehouse/not_synced",
    not_found: "lakehouse/not_synced",
    auth: "core/upstream_failed",
    edge: "core/upstream_failed",
    rate_limited: "core/upstream_failed",
    rejected: "core/upstream_failed",
    invalid_response: "core/upstream_failed",
    network: "core/upstream_failed",
    conflict: "core/upstream_failed",
  };

  test("maps every BasinError kind at runtime, keeping Basin's own words in detail and the error as cause", () => {
    for (const [kind, code] of Object.entries(runtime)) {
      const basin = new BasinError(kind as BasinErrorKind, `the ${kind} message`, { status: 400, code: 40004 });
      const mapped = toLakehouseError(basin) as PithyError;
      expect(codeOf(mapped), kind).toBe(code);
      expect(mapped.payload.detail, kind).toContain(`the ${kind} message`);
      expect(mapped.cause, kind).toBe(basin);
    }
  });

  test("during a sync, a refusal is a configuration problem and a missing resource is upstream", () => {
    expect(codeOf(toLakehouseError(new BasinError("refused", "table moved"), "sync"))).toBe("lakehouse/invalid_config");
    expect(codeOf(toLakehouseError(new BasinError("not_found", "gone"), "sync"))).toBe("core/upstream_failed");
  });

  test("a BasinSqlError is lakehouse/query_refused, naming the construct and table in detail", () => {
    const mapped = toLakehouseError(
      new BasinSqlError("refused", { construct: "UNNEST", table: "page_views", missing: ["tenant"] }),
    ) as PithyError;
    expect(codeOf(mapped)).toBe("lakehouse/query_refused");
    expect(mapped.payload.detail).toMatch(/UNNEST.*page_views.*tenant/);
  });

  test("a PithyError and anything else pass through untouched", () => {
    const pithy = new NotFoundError();
    const abort = new DOMException("aborted", "AbortError");
    expect(toLakehouseError(pithy)).toBe(pithy);
    expect(toLakehouseError(abort)).toBe(abort);
  });

  test("recognizes a second copy of either class by name", () => {
    const copy = Object.assign(new Error("x"), { name: "BasinError", kind: "edge" });
    expect(isBasinError(copy)).toBe(true);
    expect(isBasinSqlError(Object.assign(new Error("x"), { name: "BasinSqlError" }))).toBe(true);
    expect(isBasinError(new Error("x"))).toBe(false);
  });
});

describe("partialInsertOf", () => {
  const partial = { committed: [{ id: 1 }], unknown: [{ id: 2 }], notSent: [{ id: 3 }, { id: 4 }] };
  const split = new BasinError("network", "POST https://ingest got no answer. It was request 2 of 3.", { partial });

  test("reads the three sets off the translated error, and names their counts in its detail", () => {
    const mapped = toLakehouseError(split) as PithyError;
    expect(codeOf(mapped)).toBe("core/upstream_failed");
    expect(partialInsertOf(mapped)).toBe(partial);
    expect(mapped.payload.detail).toContain("committed 1, unknown 1, not sent 2");
  });

  test("writes no row into a log line of the translated error, only the counts", () => {
    const rows = { committed: [{ email: "a@example.com" }], unknown: [], notSent: [{ email: "b@example.com" }] };
    const lines: string[] = [];
    const log = createLogger({ level: "debug", sink: (record) => lines.push(serializeRecord(record)) });
    log.error("request failed", { error: toLakehouseError(new BasinError("edge", "x", { partial: rows })) });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("committed 1, unknown 0, not sent 1");
    expect(lines[0]).not.toContain("example.com");
  });

  test("reads them off the BasinError itself, and off a second copy of the class", () => {
    expect(partialInsertOf(split)).toBe(partial);
    const copy = Object.assign(new Error("x"), { name: "BasinError", kind: "network", partial });
    expect(partialInsertOf(copy)).toBe(partial);
  });

  test("is undefined for any other failure", () => {
    expect(partialInsertOf(toLakehouseError(new BasinError("edge", "x")))).toBeUndefined();
    expect(partialInsertOf(new NotFoundError())).toBeUndefined();
    expect(partialInsertOf(new Error("x"))).toBeUndefined();
    expect(partialInsertOf(undefined)).toBeUndefined();
  });
});

describe("translated", () => {
  test("rejects with the translated error", async () => {
    await expect(
      translated(async () => {
        throw new BasinError("guard", "invalid SQL: no");
      }),
    ).rejects.toMatchObject({ payload: { code: "lakehouse/query_refused" } });
    await expect(translated(async () => 7)).resolves.toBe(7);
  });
});

describe("shielded", () => {
  class Builder {
    #step: number;
    constructor(step = 0) {
      this.#step = step;
    }
    next(): Builder {
      return new Builder(this.#step + 1);
    }
    compile(): number {
      if (this.#step > 2) throw new BasinSqlError("too deep");
      return this.#step;
    }
    async execute(): Promise<number> {
      if (this.#step === 2) throw new BasinError("edge", "80001");
      return this.#step;
    }
  }

  test("follows builders, keeps private fields working, and translates sync throws and rejections", async () => {
    const root = shielded(new Builder());
    expect(await root.next().execute()).toBe(1);
    expect(root.next().compile()).toBe(1);
    await expect(root.next().next().execute()).rejects.toMatchObject({ payload: { code: "core/upstream_failed" } });
    expect(() => root.next().next().next().compile()).toThrow(PithyError);
  });
});
