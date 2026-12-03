// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError } from "@pithy-sh/basin/src/error";
import { manifest, pageViews, pageViewsDaily } from "@pithy-sh/basin/src/testing/exampleTables";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import { defineLakehouse } from "../define/lakehouse";
import { localTarget } from "./localTarget";
import { bucketPath, callLocal } from "./localWriter";

const dev = { origin: "http://127.0.0.1:9999", token: "session-token" };
const analytics = defineLakehouse({ name: "analytics", tables: [pageViews, pageViewsDaily] });

function recorder(answer: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    return answer(url, init);
  };
  return { calls, fetch: fetch as typeof globalThis.fetch };
}

describe("callLocal", () => {
  test("posts the body with the session's token and answers the result", async () => {
    const { calls, fetch } = recorder(() => Response.json({ success: true, result: { ok: 1 } }));
    expect(await callLocal(dev, fetch, "/sync", { a: 1 })).toEqual({ ok: 1 });
    expect(calls[0]?.url).toBe("http://127.0.0.1:9999/sync");
    expect(calls[0]?.init?.headers).toMatchObject({ authorization: "Bearer session-token" });
    expect(calls[0]?.init?.body).toBe('{"a":1}');
  });

  test("a failure the local Basin reports arrives as the BasinError it threw", async () => {
    const { fetch } = recorder(() =>
      Response.json(
        { success: false, failure: { kind: "not_found", message: "no table", status: 404 } },
        { status: 404 },
      ),
    );
    const thrown = await callLocal(dev, fetch, "/x", {}).catch((error: unknown) => error);
    expect(thrown).toBeInstanceOf(BasinError);
    expect(thrown).toMatchObject({ kind: "not_found", message: "no table", status: 404 });
  });

  test("a service that does not answer is core/upstream_failed, naming pithy dev", async () => {
    const thrown = await callLocal(dev, (async () => Promise.reject(new Error("refused"))) as never, "/x", {}).catch(
      (error: unknown) => error,
    );
    expect(thrown instanceof PithyError && thrown.payload.code).toBe("core/upstream_failed");
  });
});

describe("localTarget", () => {
  test("reads the bucket's versions, and deletes rows through the bucket's route", async () => {
    const { calls, fetch } = recorder((url) =>
      url.includes("/versions/")
        ? Response.json(manifest)
        : Response.json({ success: true, result: { replacedRows: 0, writtenRows: 0, attempts: 1 } }),
    );
    const target = await localTarget(dev, analytics, fetch);
    expect(target.versions.tables.pageViewsDaily).toBeDefined();
    await target.deleter.deleteRows("analytics", "page_views__11111111", { equals: { tenant_id: "a" } } as never);
    expect(calls.at(-1)?.url).toBe(`http://127.0.0.1:9999${bucketPath("lakehouse-analytics", "delete-rows")}`);
    expect(calls.at(-1)?.init?.body).toContain('"table":"page_views__11111111"');
    expect(bucketPath("lakehouse-analytics", "replace-window")).toBe("/buckets/lakehouse-analytics/replace-window");
  });

  test("writes windows, backfilled days and cleared older days through the bucket's routes, and names its bucket", async () => {
    const { calls, fetch } = recorder((url) =>
      url.includes("/versions/")
        ? Response.json(manifest)
        : Response.json({ success: true, result: { replacedRows: 0, writtenRows: 0, attempts: 1 } }),
    );
    const target = await localTarget(dev, analytics, fetch);
    expect(target.bucket).toBe("lakehouse-analytics");
    await target.writer.replaceWindow("analytics", "page_views_daily__1", {} as never, []);
    expect(calls.at(-1)?.url).toBe(`http://127.0.0.1:9999${bucketPath("lakehouse-analytics", "replace-window")}`);
    await target.writer.backfillDay("analytics", "page_views__1", {} as never, []);
    expect(calls.at(-1)?.url).toBe(`http://127.0.0.1:9999${bucketPath("lakehouse-analytics", "backfill-day")}`);
    await target.writer.clearDay("analytics", "page_views__0", {} as never, [], { dryRun: true });
    expect(calls.at(-1)?.url).toBe(`http://127.0.0.1:9999${bucketPath("lakehouse-analytics", "clear-day")}`);
    expect(calls.at(-1)?.init?.body).toContain('"dryRun":true');
  });
});
