// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError, type BasinErrorKind } from "@pithy-sh/basin/src/error";
import { NotFoundError, PithyError } from "@pithy-sh/core/src/error/pithyError";
import { BasinSqlError } from "kysely-basin/src/error";
import { describe, expect, test } from "vitest";
import { isBasinError, isBasinSqlError, shielded, toLakehouseError, translated } from "./wrap";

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
