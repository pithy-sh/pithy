// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { z } from "zod";
import { BasinError } from "../error";
import { fakeFetch } from "../testing/fakeFetch";
import { catalogGet, sinkFailures, tableExpiryRefused } from "../testing/probe";
import { callCloudflare, callIceberg, retryAfterMs } from "./http";

const URL = "https://api.example.test/thing";
const Result = z.object({ name: z.string() });

async function failure(promise: Promise<unknown>): Promise<BasinError> {
  const error = await promise.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(BasinError);
  return error as BasinError;
}

const limited = (body: string, retryAfter?: string) => async () =>
  new Response(body, { status: 429, headers: retryAfter === undefined ? {} : { "retry-after": retryAfter } });

describe("retryAfterMs", () => {
  const NOW = Date.parse("2026-11-02T12:00:00Z");

  it("reads a number of seconds", () => {
    expect(retryAfterMs("2", NOW)).toBe(2000);
    expect(retryAfterMs(" 0 ", NOW)).toBe(0);
  });

  it("reads an HTTP date as the wait until it, and a date already past as no wait", () => {
    expect(retryAfterMs("Mon, 02 Nov 2026 12:00:03 GMT", NOW)).toBe(3000);
    expect(retryAfterMs("Mon, 02 Nov 2026 11:59:00 GMT", NOW)).toBe(0);
  });

  it("reads no header, or one it cannot parse, as none", () => {
    expect(retryAfterMs(null, NOW)).toBeUndefined();
    expect(retryAfterMs("soon", NOW)).toBeUndefined();
    expect(retryAfterMs("-1", NOW)).toBeUndefined();
    expect(retryAfterMs("1.5", NOW)).toBeUndefined();
  });
});

describe("callCloudflare", () => {
  it("returns the validated result and sends the bearer token and JSON body", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: URL,
      reply: { json: { success: true, errors: [], messages: [], result: { name: "a" } } },
    });
    const result = await callCloudflare(
      { token: "t0k", fetch: fake.fetch },
      { method: "POST", url: URL, body: { x: 1 } },
      Result,
      "Thing",
    );
    expect(result).toEqual({ name: "a" });
    expect(fake.requests[0]?.headers.authorization).toBe("Bearer t0k");
    expect(fake.requests[0]?.headers["content-type"]).toBe("application/json");
    expect(fake.requests[0]?.body).toEqual({ x: 1 });
  });

  it("accepts the object form of `messages` the catalog API sends", async () => {
    const fake = fakeFetch({ method: "GET", url: URL, reply: { json: catalogGet } });
    const result = await callCloudflare(
      { token: "t", fetch: fake.fetch },
      { method: "GET", url: URL },
      z.looseObject({ bucket: z.string() }),
      "Catalog",
    );
    expect(result.bucket).toBe("analytics-bucket");
  });

  it("throws a reported failure as a BasinError with its status, code and message", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: URL,
      reply: { status: 422, json: sinkFailures.privatePreview.body },
    });
    const error = await failure(
      callCloudflare({ token: "t", fetch: fake.fetch }, { method: "POST", url: URL, body: {} }, Result, "Sink"),
    );
    expect(error).toMatchObject({ kind: "rejected", status: 422, code: 1012 });
    expect(error.message).toBe("Sink failed: custom partitioning is in Private Preview");
  });

  it("throws the catalog's 40013 as rejected", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: URL,
      reply: { status: tableExpiryRefused.status, json: tableExpiryRefused.body },
    });
    const error = await failure(
      callCloudflare({ token: "t", fetch: fake.fetch }, { method: "POST", url: URL, body: {} }, Result, "Maintenance"),
    );
    expect(error).toMatchObject({ kind: "rejected", code: 40013 });
  });

  it("refuses a result its schema refuses, as invalid_response, never returning it", async () => {
    const fake = fakeFetch({
      method: "GET",
      url: URL,
      reply: { json: { success: true, errors: [], result: { name: 7, __proto__: { polluted: true } } } },
    });
    const error = await failure(
      callCloudflare({ token: "t", fetch: fake.fetch }, { method: "GET", url: URL }, Result, "Thing"),
    );
    expect(error.kind).toBe("invalid_response");
    expect(error.message).toContain("name");
  });

  it("refuses a body that is not JSON, and one that is not an envelope", async () => {
    const html = fakeFetch({ method: "GET", url: URL, reply: { text: "<html>gateway</html>" } });
    expect(
      (await failure(callCloudflare({ token: "t", fetch: html.fetch }, { method: "GET", url: URL }, Result, "Thing")))
        .kind,
    ).toBe("invalid_response");
    const bare = fakeFetch({ method: "GET", url: URL, reply: { json: [1, 2] } });
    expect(
      (await failure(callCloudflare({ token: "t", fetch: bare.fetch }, { method: "GET", url: URL }, Result, "Thing")))
        .kind,
    ).toBe("invalid_response");
  });

  it("classifies a failure with no envelope on its status", async () => {
    const fake = fakeFetch({ method: "GET", url: URL, reply: { status: 503, text: "{}" } });
    expect(
      (await failure(callCloudflare({ token: "t", fetch: fake.fetch }, { method: "GET", url: URL }, Result, "Thing")))
        .kind,
    ).toBe("edge");
  });

  it("classifies a failure whose body is not JSON on its status, so an edge HTML page is an edge failure", async () => {
    const fake = fakeFetch({ method: "GET", url: URL, reply: { status: 502, text: "<html>502 Bad Gateway</html>" } });
    const error = await failure(
      callCloudflare({ token: "t", fetch: fake.fetch }, { method: "GET", url: URL }, Result, "Thing"),
    );
    expect(error.kind).toBe("edge");
    expect(error.status).toBe(502);
  });

  it("throws a 429 as rate_limited, carrying Retry-After, from an envelope or a body that is not one", async () => {
    const envelope = JSON.stringify({ success: false, errors: [{ code: 10000, message: "Rate limited" }] });
    const error = await failure(
      callCloudflare({ token: "t", fetch: limited(envelope, "3") }, { method: "GET", url: URL }, Result, "Thing"),
    );
    expect(error).toMatchObject({ kind: "rate_limited", status: 429, retryAfterMs: 3000, retryable: true });
    const bare = await failure(
      callCloudflare({ token: "t", fetch: limited("Too Many Requests") }, { method: "GET", url: URL }, Result, "Thing"),
    );
    expect(bare).toMatchObject({ kind: "rate_limited", status: 429, retryAfterMs: undefined });
    const unwrapped = await failure(
      callCloudflare({ token: "t", fetch: limited("{}", "1") }, { method: "GET", url: URL }, Result, "Thing"),
    );
    expect(unwrapped).toMatchObject({ kind: "rate_limited", retryAfterMs: 1000 });
  });

  it("turns a network failure into kind network, without the query string", async () => {
    const error = await failure(
      callCloudflare(
        { token: "t", fetch: async () => Promise.reject(new TypeError("fetch failed")) },
        { method: "GET", url: `${URL}?secret=1` },
        Result,
        "Thing",
      ),
    );
    expect(error.kind).toBe("network");
    expect(error.message).not.toContain("secret");
  });

  it("hands a 204 to the schema as null", async () => {
    const fake = fakeFetch({ method: "POST", url: URL, reply: { status: 204 } });
    expect(
      await callCloudflare({ token: "t", fetch: fake.fetch }, { method: "POST", url: URL }, z.null(), "Disable"),
    ).toBeNull();
  });
});

describe("callIceberg", () => {
  const broken = (status: number) => async () =>
    new Response(new ReadableStream({ start: (controller) => controller.error(new Error("connection reset")) }), {
      status,
      headers: { "retry-after": "1" },
    });

  it("throws a success whose body broke off as kind network, keeping its status, without the query string", async () => {
    const error = await failure(
      callIceberg(
        { token: "t", fetch: broken(200) },
        { method: "POST", url: `${URL}?secret=1` },
        z.unknown(),
        "Commit",
      ),
    );
    expect(error).toMatchObject({ kind: "network", status: 200 });
    expect(error.message).toContain("could not be read");
    expect(error.message).not.toContain("secret");
  });

  it("classifies a failure whose body broke off on its status", async () => {
    const error = await failure(
      callIceberg({ token: "t", fetch: broken(429) }, { method: "POST", url: URL }, z.unknown(), "Commit"),
    );
    expect(error).toMatchObject({ kind: "rate_limited", status: 429, retryAfterMs: 1000 });
  });

  it("returns the bare document, validated", async () => {
    const fake = fakeFetch({ method: "GET", url: URL, reply: { json: { overrides: { prefix: "p" } } } });
    const result = await callIceberg(
      { token: "t", fetch: fake.fetch },
      { method: "GET", url: URL },
      z.looseObject({ overrides: z.looseObject({ prefix: z.string() }) }),
      "Config",
    );
    expect(result.overrides.prefix).toBe("p");
  });

  it("throws the Iceberg error body as a BasinError", async () => {
    const fake = fakeFetch({
      method: "GET",
      url: URL,
      reply: {
        status: 404,
        json: { error: { message: "Table does not exist: probe.events", type: "NoSuchTableException", code: 404 } },
      },
    });
    const error = await failure(
      callIceberg({ token: "t", fetch: fake.fetch }, { method: "GET", url: URL }, z.unknown(), "Load table"),
    );
    expect(error).toMatchObject({ kind: "not_found", status: 404 });
    expect(error.message).toBe("Load table failed: Table does not exist: probe.events");
  });

  it("keeps the status of a refused commit, so a caller can tell a table that moved from one that refused", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: URL,
      reply: {
        status: 409,
        json: {
          error: {
            message: "CatalogCommitConflicts => Requirement failed: Branch or tag `main` not found",
            type: "CatalogCommitConflicts",
            code: 409,
          },
        },
      },
    });
    const error = await failure(
      callIceberg({ token: "t", fetch: fake.fetch }, { method: "POST", url: URL, body: {} }, z.unknown(), "Commit"),
    );
    expect(error).toMatchObject({ kind: "rejected", status: 409 });
  });

  it("throws a rate-limited commit as rate_limited, carrying Retry-After", async () => {
    const body = JSON.stringify({
      error: { message: "Rate limit exceeded: too many commits to this table or view", code: 429 },
    });
    const error = await failure(
      callIceberg(
        { token: "t", fetch: limited(body, "2") },
        { method: "POST", url: URL, body: {} },
        z.unknown(),
        "Commit",
      ),
    );
    expect(error).toMatchObject({ kind: "rate_limited", status: 429, retryAfterMs: 2000, retryable: true });
    expect(error.message).toBe("Commit failed: Rate limit exceeded: too many commits to this table or view");
  });

  it("sends an encoded body as it is, and decodes the answer with the decoder it is given", async () => {
    const fake = fakeFetch({ method: "POST", url: URL, reply: { text: '{"id":9007199254740993}' } });
    const result = await callIceberg(
      { token: "t", fetch: fake.fetch },
      { method: "POST", url: URL, encodedBody: '{"id":9007199254740993}' },
      z.looseObject({ id: z.bigint() }),
      "Commit",
      (text) => ({ id: BigInt(/\d+/.exec(text)?.[0] ?? "0") }),
    );
    expect(result.id).toBe(9007199254740993n);
    expect(fake.requests[0]?.headers["content-type"]).toBe("application/json");
    expect(fake.requests[0]?.text).toBe('{"id":9007199254740993}');
  });

  it("refuses an answer its decoder cannot read as invalid_response", async () => {
    const fake = fakeFetch({ method: "GET", url: URL, reply: { text: "{" } });
    const error = await failure(
      callIceberg({ token: "t", fetch: fake.fetch }, { method: "GET", url: URL }, z.unknown(), "Load", () => {
        throw new SyntaxError("bad");
      }),
    );
    expect(error).toMatchObject({ kind: "invalid_response", status: 200 });
  });
});
