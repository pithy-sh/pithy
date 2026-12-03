// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, test } from "vitest";
import { deleteLiveBucket } from "./liveBucket";

/** R2 as a live suite's cleanup meets it: one object, one incomplete upload, and a delete refused while it is there. */
function account() {
  const calls: string[] = [];
  let objects = ["data/a.parquet"];
  let uploads = [{ key: "data/b.parquet", id: "u-1" }];
  let bucket = true;
  const fetcher = async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    calls.push(`${method} ${url.replace(/^https:\/\/[^/]+/, "")}`);
    const answer = (status: number, body = "") => new Response(body === "" ? null : body, { status });
    if (url.endsWith("/tokens/verify")) return answer(200, JSON.stringify({ result: { id: "token-id" } }));
    if (url.includes("?uploads")) {
      const listed = uploads.map((each) => `<Upload><Key>${each.key}</Key><UploadId>${each.id}</UploadId></Upload>`);
      return answer(200, `<ListMultipartUploadsResult>${listed.join("")}</ListMultipartUploadsResult>`);
    }
    if (url.includes("?uploadId=")) {
      uploads = [];
      return answer(204);
    }
    if (url.includes("/objects?")) return answer(200, JSON.stringify({ result: objects.map((key) => ({ key })) }));
    if (url.includes("/objects/")) {
      objects = [];
      return answer(200, "{}");
    }
    if (method === "DELETE") {
      if (uploads.length > 0 || objects.length > 0) return answer(409, JSON.stringify({ errors: [{ code: 10008 }] }));
      bucket = false;
      return answer(200, "{}");
    }
    return answer(bucket ? 200 : 404, "{}");
  };
  return { calls, fetcher: fetcher as typeof fetch };
}

describe("deleteLiveBucket", () => {
  test("deletes the objects, aborts the incomplete uploads, then deletes the bucket until R2 answers 404", async () => {
    const { calls, fetcher } = account();
    await deleteLiveBucket({ accountId: "acct", token: "t", bucket: "probe", fetch: fetcher, pauseMs: 0 });
    expect(calls).toContain("DELETE /probe/data/b.parquet?uploadId=u-1");
    expect(calls.indexOf("DELETE /probe/data/b.parquet?uploadId=u-1")).toBeLessThan(
      calls.indexOf("DELETE /client/v4/accounts/acct/r2/buckets/probe"),
    );
    expect(calls.at(-1)).toBe("GET /client/v4/accounts/acct/r2/buckets/probe");
  });

  test("throws once the bucket outlasts its deadline", async () => {
    const stuck = (async (input: string | URL | Request) =>
      String(input).endsWith("/tokens/verify")
        ? new Response(JSON.stringify({ result: { id: "x" } }), { status: 200 })
        : new Response("{}", { status: String(input).includes("?uploads") ? 403 : 200 })) as typeof fetch;
    await expect(
      deleteLiveBucket({ accountId: "a", token: "t", bucket: "probe", fetch: stuck, timeoutMs: 0, pauseMs: 0 }),
    ).rejects.toThrow(/still there/);
  });
});
