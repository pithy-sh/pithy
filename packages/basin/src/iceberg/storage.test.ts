// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { BasinError } from "../error";
import { memoryBasin } from "../testing/memoryBasin";
import { ACCOUNT, vendedConfig } from "../testing/probe";
import { createR2Storage, objectUrl } from "./storage";

const R2 = `https://${ACCOUNT}.r2.cloudflarestorage.com`;

async function failure(promise: Promise<unknown>): Promise<BasinError> {
  const error = await promise.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(BasinError);
  return error as BasinError;
}

describe("objectUrl", () => {
  it("maps s3://bucket/key path-style onto the vended endpoint, trailing slash or not", () => {
    expect(objectUrl(`${R2}/`, "s3://b/data/x.parquet")).toBe(`${R2}/b/data/x.parquet`);
    expect(objectUrl(R2, "s3a://b/k")).toBe(`${R2}/b/k`);
  });

  it("leaves any other address as it is", () => {
    expect(objectUrl(R2, "https://elsewhere.test/x")).toBe("https://elsewhere.test/x");
  });
});

describe("createR2Storage", () => {
  it("writes, reads a range and deletes an object, each request SigV4-signed through the given fetch", async () => {
    const basin = memoryBasin();
    const storage = createR2Storage({ config: vendedConfig, fetch: basin.fetch });
    const writer = storage.writer?.("s3://analytics-bucket/data/a.bin");
    writer?.appendBytes(new Uint8Array([1, 2, 3, 4, 5]));
    await writer?.finish();
    expect(basin.objects.get("analytics-bucket/data/a.bin")).toEqual(new Uint8Array([1, 2, 3, 4, 5]));

    const buffer = await storage.reader("s3://analytics-bucket/data/a.bin");
    expect(buffer.byteLength).toBe(5);
    expect(new Uint8Array(await buffer.slice(1, 3))).toEqual(new Uint8Array([2, 3]));
    expect(new Uint8Array(await buffer.slice(3))).toEqual(new Uint8Array([4, 5]));

    await storage.deleter?.("s3://analytics-bucket/data/a.bin");
    expect(basin.objects.has("analytics-bucket/data/a.bin")).toBe(false);

    expect(basin.requests.map((request) => request.method)).toEqual(["PUT", "HEAD", "GET", "GET", "DELETE"]);
    for (const request of basin.requests) {
      expect(request.url).toBe(`${R2}/analytics-bucket/data/a.bin`);
      expect(request.headers.authorization).toMatch(
        new RegExp(`^AWS4-HMAC-SHA256 Credential=${vendedConfig["s3.access-key-id"]}/\\d{8}/auto/s3/aws4_request`),
      );
      expect(request.headers.authorization).not.toContain(vendedConfig["s3.secret-access-key"]);
    }
    expect(basin.requests[2]?.headers.range).toBe("bytes=1-2");
  });

  it("reads with the length it is given, sending no HEAD", async () => {
    const basin = memoryBasin();
    basin.objects.set("analytics-bucket/k", new Uint8Array([9, 8]));
    const storage = createR2Storage({ config: vendedConfig, fetch: basin.fetch });
    const buffer = await storage.reader("s3://analytics-bucket/k", 2);
    expect(new Uint8Array(await buffer.slice(0))).toEqual(new Uint8Array([9, 8]));
    expect(basin.requests.map((request) => request.method)).toEqual(["GET"]);
  });

  it("counts a delete of an object already gone as done", async () => {
    const fetch = async () => new Response(null, { status: 404 });
    await createR2Storage({ config: vendedConfig, fetch }).deleter?.("s3://b/gone");
  });

  it("throws a missing object as not_found and a refused signature as auth", async () => {
    const basin = memoryBasin();
    const storage = createR2Storage({ config: vendedConfig, fetch: basin.fetch });
    expect(await failure(Promise.resolve(storage.reader("s3://analytics-bucket/none")))).toMatchObject({
      kind: "not_found",
      status: 404,
    });
    const refusing = async () => new Response("<Error/>", { status: 403 });
    const writer = createR2Storage({ config: vendedConfig, fetch: refusing }).writer?.("s3://b/k");
    expect(await failure(Promise.resolve(writer?.finish()))).toMatchObject({ kind: "auth", status: 403 });
  });

  it("throws a 429 as rate_limited, carrying Retry-After, and a 5xx as edge", async () => {
    const read = async (fetch: () => Promise<Response>) =>
      (await createR2Storage({ config: vendedConfig, fetch }).reader("s3://b/k", 2)).slice(0);
    const limiting = async () => new Response("<Error/>", { status: 429, headers: { "retry-after": "4" } });
    expect(await failure(read(limiting))).toMatchObject({ kind: "rate_limited", status: 429, retryAfterMs: 4000 });
    const failing = async () => new Response("<Error/>", { status: 500 });
    expect(await failure(read(failing))).toMatchObject({ kind: "edge", status: 500, retryAfterMs: undefined });
  });

  it("throws a request that got no answer as network, naming the object and nothing secret", async () => {
    const fetch = async () => {
      throw new TypeError("connection reset");
    };
    const error = await failure(
      createR2Storage({ config: vendedConfig, fetch }).deleter?.("s3://b/k") as Promise<void>,
    );
    expect(error.kind).toBe("network");
    expect(error.message).toBe("DELETE s3://b/k got no answer.");
  });

  it("refuses a HEAD with no content-length as invalid_response", async () => {
    const fetch = async () => new Response(null, { status: 200 });
    expect(
      await failure(Promise.resolve(createR2Storage({ config: vendedConfig, fetch }).reader("s3://b/k"))),
    ).toMatchObject({
      kind: "invalid_response",
    });
  });

  it("signs with the session token when the credentials carry one", async () => {
    const basin = memoryBasin();
    const storage = createR2Storage({
      config: { ...vendedConfig, "s3.session-token": "session" },
      fetch: basin.fetch,
    });
    await storage.deleter?.("s3://analytics-bucket/k");
    expect(basin.requests[0]?.headers["x-amz-security-token"]).toBe("session");
  });
});
