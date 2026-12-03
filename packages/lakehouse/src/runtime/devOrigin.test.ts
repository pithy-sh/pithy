// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { manifest } from "@pithy-sh/basin/src/testing/exampleTables";
import { fakeFetch } from "@pithy-sh/basin/src/testing/fakeFetch";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { LAKEHOUSE_ORIGIN_VAR } from "@pithy-sh/core/src/worker/identity";
import { describe, expect, test } from "vitest";
import { devOriginFor, devOriginValue, fetchLocalVersions, localLakehouseBucket, parseDevOrigin } from "./devOrigin";

const origin = { origin: "http://127.0.0.1:41234", token: "a1b2c3" };

async function codeOf(work: () => Promise<unknown>): Promise<string> {
  try {
    await work();
  } catch (error) {
    return error instanceof PithyError ? error.payload.code : "not a PithyError";
  }
  return "resolved";
}

describe("the dev var", () => {
  test("carries the origin and the session's token in one value, and reads back to both", () => {
    const value = devOriginValue(origin);
    expect(value).toBe("http://pithy:a1b2c3@127.0.0.1:41234");
    expect(parseDevOrigin(value)).toEqual(origin);
  });

  test("is honored only under dev", () => {
    const value = devOriginValue(origin);
    expect(devOriginFor({ ENVIRONMENT: "dev", [LAKEHOUSE_ORIGIN_VAR]: value })).toEqual(origin);
    expect(devOriginFor({ ENVIRONMENT: "prod", [LAKEHOUSE_ORIGIN_VAR]: value })).toBeUndefined();
    expect(devOriginFor({ ENVIRONMENT: "staging", [LAKEHOUSE_ORIGIN_VAR]: value })).toBeUndefined();
    expect(devOriginFor({ ENVIRONMENT: "feature", [LAKEHOUSE_ORIGIN_VAR]: value })).toBeUndefined();
    expect(devOriginFor({ [LAKEHOUSE_ORIGIN_VAR]: value })).toBeUndefined();
    expect(devOriginFor({ ENVIRONMENT: "dev" })).toBeUndefined();
    expect(devOriginFor({ ENVIRONMENT: "dev", [LAKEHOUSE_ORIGIN_VAR]: "" })).toBeUndefined();
  });

  test("names the environment by the option over the var when one is given", () => {
    const env = { ENVIRONMENT: "dev", [LAKEHOUSE_ORIGIN_VAR]: devOriginValue(origin) };
    expect(devOriginFor(env, "prod")).toBeUndefined();
    expect(devOriginFor({ ...env, ENVIRONMENT: "prod" }, "dev")).toEqual(origin);
  });

  test("refuses an origin that is not loopback, or carries no token", () => {
    for (const value of [
      "http://pithy:t@example.com:8080",
      "http://pithy:t@10.0.0.5:8080",
      "http://127.0.0.1:8080",
      "ftp://pithy:t@127.0.0.1:8080",
      "not a url",
    ]) {
      expect(() => parseDevOrigin(value), value).toThrow(PithyError);
    }
    expect(parseDevOrigin("http://pithy:t@localhost:9000")).toEqual({ origin: "http://localhost:9000", token: "t" });
    expect(parseDevOrigin("http://pithy:t@[::1]:9000")).toEqual({ origin: "http://[::1]:9000", token: "t" });
  });
});

describe("localLakehouseBucket", () => {
  test("is the lakehouse's own bucket segment, so two lakehouses never share a local store", () => {
    expect(localLakehouseBucket("analytics")).toBe("lakehouse-analytics");
    expect(localLakehouseBucket("productTelemetry")).toBe("lakehouse-product-telemetry");
  });
});

describe("fetchLocalVersions", () => {
  test("reads the manifest the emulator keeps, with the session's token", async () => {
    const fake = fakeFetch({
      method: "GET",
      url: `${origin.origin}/versions/lakehouse-analytics`,
      reply: { json: manifest },
    });
    expect(await fetchLocalVersions(origin, "lakehouse-analytics", fake.fetch)).toEqual(manifest);
    expect(fake.requests[0]?.headers.authorization).toBe("Bearer a1b2c3");
  });

  test("answers lakehouse/not_synced for a lakehouse the session does not serve", async () => {
    const fake = fakeFetch({
      method: "GET",
      url: `${origin.origin}/versions/lakehouse-analytics`,
      reply: { status: 404, json: { success: false, errors: [{ code: 7003, message: "no such lakehouse" }] } },
    });
    expect(await codeOf(() => fetchLocalVersions(origin, "lakehouse-analytics", fake.fetch))).toBe(
      "lakehouse/not_synced",
    );
  });

  test("answers core/upstream_failed when nothing answers at the origin", async () => {
    const refused = async () => {
      throw new TypeError("fetch failed");
    };
    expect(await codeOf(() => fetchLocalVersions(origin, "lakehouse-analytics", refused))).toBe("core/upstream_failed");
  });

  test("answers core/upstream_failed for a body that is not a manifest", async () => {
    const fake = fakeFetch({
      method: "GET",
      url: `${origin.origin}/versions/lakehouse-analytics`,
      reply: { json: { tables: "no" } },
    });
    expect(await codeOf(() => fetchLocalVersions(origin, "lakehouse-analytics", fake.fetch))).toBe(
      "core/upstream_failed",
    );
  });
});
