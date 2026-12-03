// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError } from "@pithy-sh/basin/src/error";
import { manifest, pageViews, pageViewsDaily } from "@pithy-sh/basin/src/testing/exampleTables";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import { defineLakehouse } from "../define/lakehouse";
import { runMaterialize } from "../ops/run";
import { rollupAnswer, rollupLakehouse, rollupManifest, servedRollupLakehouse } from "../testing/systemJobs";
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
    expect(target.local).toBe(true);
    await target.writer.replaceWindow("analytics", "page_views_daily__1", {} as never, []);
    expect(calls.at(-1)?.url).toBe(`http://127.0.0.1:9999${bucketPath("lakehouse-analytics", "replace-window")}`);
    await target.writer.backfillDay("analytics", "page_views__1", {} as never, []);
    expect(calls.at(-1)?.url).toBe(`http://127.0.0.1:9999${bucketPath("lakehouse-analytics", "backfill-day")}`);
    await target.writer.clearDay("analytics", "page_views__0", {} as never, [], { dryRun: true });
    expect(calls.at(-1)?.url).toBe(`http://127.0.0.1:9999${bucketPath("lakehouse-analytics", "clear-day")}`);
    expect(calls.at(-1)?.init?.body).toContain('"dryRun":true');
  });
});

describe("localTarget under pithy dev, with a system job", () => {
  const window = { from: "2026-11-01T00:00:00.000Z", to: "2026-11-02T00:00:00.000Z" };
  const local = (sent: string[]) =>
    recorder((url, init) => {
      if (url.includes("/versions/")) return Response.json(rollupManifest);
      if (url.includes("/basin-sql/")) {
        sent.push(String(JSON.parse(String(init?.body)).query));
        return Response.json(rollupAnswer);
      }
      return Response.json({ success: true, result: { replacedRows: 0, writtenRows: 2, attempts: 1 } });
    });

  test("materializes every tenant's window in one query, with no tenant filter and every time bound", async () => {
    const sent: string[] = [];
    const { calls, fetch } = local(sent);
    const run = await runMaterialize(
      await localTarget(dev, servedRollupLakehouse, fetch),
      servedRollupLakehouse,
      "allTenantsPages",
      window,
    );
    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toContain('"tenant_id" =');
    expect(sent[0]).toContain(`"occurred_at" >= TIMESTAMP '2026-11-01T00:00:00.000Z'`);
    const written = JSON.parse(String(calls.at(-1)?.init?.body)) as { scope: { equals: object }; records: unknown[] };
    expect(calls.at(-1)?.url).toContain("replace-window");
    expect(written.scope.equals).toEqual({});
    expect(written.records).toHaveLength(2);
    expect(run).toMatchObject({ materialization: "allTenantsPages", into: "pageViewsDaily", rowsWritten: 2 });
  });

  test("refuses the same run on a lakehouse that declares no job, before any query is sent", async () => {
    const sent: string[] = [];
    const { fetch } = local(sent);
    const refused = await runMaterialize(
      await localTarget(dev, rollupLakehouse, fetch),
      rollupLakehouse,
      "allTenantsPages",
      window,
    ).catch((error: unknown) => error);
    expect(refused instanceof PithyError && refused.payload.code).toBe("lakehouse/invalid_config");
    expect(String((refused as PithyError).payload.detail)).toContain("is not a system job this Basin declares");
    expect(sent).toEqual([]);
  });
});
