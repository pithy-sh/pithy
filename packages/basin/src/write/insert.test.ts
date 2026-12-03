// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { BasinError } from "../error";
import { interactions, manifest, pageViews } from "../testing/exampleTables";
import { fakeFetch } from "../testing/fakeFetch";
import { ingestCommitted } from "../testing/probe";
import type { TableVersion } from "../versions/manifest";
import { encodeRow, insertRows, MAX_INGEST_BYTES, type StreamBinding } from "./insert";

const newest = manifest.tables.pageViews?.versions.at(-1) as TableVersion;
const ENDPOINT = newest.endpoint as string;
const now = new Date("2026-12-02T12:00:00.000Z");
const view = (occurredAt: Date, page = "/") => ({
  tenantId: "acme",
  sessionId: "s1",
  page,
  pageType: "home",
  referrerHost: null,
  utmSource: null,
  occurredAt,
});

describe("insertRows", () => {
  const stable: TableVersion = { ...newest, stream: "stable" };
  const encoded = {
    occurred_at: "2026-12-02T11:59:00.000Z",
    page: "/",
    page_type: "home",
    referrer_host: null,
    session_id: "s1",
    tenant_id: "acme",
    utm_source: null,
  };

  it("sends each row as { value: row } over HTTP to a stable stream", async () => {
    const fake = fakeFetch({ method: "POST", url: ENDPOINT, reply: { json: ingestCommitted(1) } });
    await insertRows(
      pageViews,
      stable,
      [view(new Date("2026-12-02T11:59:00.000Z"))],
      { token: "t", fetch: fake.fetch },
      now,
    );
    expect(fake.requests[0]?.body).toEqual([{ value: encoded }]);
  });

  it("sends each row as { value: row } through a binding to a stable stream", async () => {
    const sent: unknown[] = [];
    const binding: StreamBinding = { send: async (records) => void sent.push(...records) };
    await insertRows(
      pageViews,
      stable,
      [view(new Date("2026-12-02T11:59:00.000Z"))],
      { bindings: { pageViews: binding } },
      now,
    );
    expect(sent).toEqual([{ value: encoded }]);
  });

  it("still validates every row before anything is sent to a stable stream", async () => {
    const fake = fakeFetch();
    await expect(
      insertRows(pageViews, stable, [{ ...view(now), page: 5 } as never], { token: "t", fetch: fake.fetch }, now),
    ).rejects.toMatchObject({ kind: "invalid_row" });
    expect(fake.requests).toEqual([]);
  });

  it("sends validated rows to the newest version's ingest endpoint, snake_case, timestamps as ISO strings", async () => {
    const fake = fakeFetch({ method: "POST", url: ENDPOINT, reply: { json: ingestCommitted(1) } });
    const result = await insertRows(
      pageViews,
      newest,
      [view(new Date("2026-12-02T11:59:00.000Z"))],
      { token: "send-token", fetch: fake.fetch },
      now,
    );
    expect(result).toEqual({ committed: 1, late: [], early: [] });
    expect(fake.requests[0]?.headers.authorization).toBe("Bearer send-token");
    expect(fake.requests[0]?.body).toEqual([
      {
        occurred_at: "2026-12-02T11:59:00.000Z",
        page: "/",
        page_type: "home",
        referrer_host: null,
        session_id: "s1",
        tenant_id: "acme",
        utm_source: null,
      },
    ]);
  });

  it("splits HTTP ingest into requests each under MAX_INGEST_BYTES, in order, summing what each committed", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: ENDPOINT,
      reply: (request) => ({ json: ingestCommitted((request.body as unknown[]).length) }),
    });
    const page = "/".padEnd(1024 * 1024, "x");
    const rows = Array.from({ length: 10 }, (_, index) => view(now, `${page}${index}`));
    const result = await insertRows(pageViews, newest, rows, { token: "t", fetch: fake.fetch }, now);
    expect(result.committed).toBe(10);
    expect(fake.requests.length).toBeGreaterThan(2);
    const sent = fake.requests.flatMap((request) => request.body as { page: string }[]);
    expect(sent.map((row) => row.page)).toEqual(rows.map((row) => row.page));
    for (const request of fake.requests) {
      const bytes = new TextEncoder().encode(JSON.stringify(request.body)).byteLength;
      expect(bytes).toBeLessThanOrEqual(MAX_INGEST_BYTES);
    }
  });

  it("refuses a row larger than one ingest request carries, sending nothing", async () => {
    const fake = fakeFetch({ method: "POST", url: ENDPOINT, reply: { json: ingestCommitted(1) } });
    const huge = view(now, "/".padEnd(MAX_INGEST_BYTES, "x"));
    await expect(insertRows(pageViews, newest, [huge], { token: "t", fetch: fake.fetch }, now)).rejects.toMatchObject({
      kind: "invalid_row",
    });
    expect(fake.requests).toEqual([]);
  });

  it("sends a row later than maxLateness and returns it in late", async () => {
    const fake = fakeFetch({ method: "POST", url: ENDPOINT, reply: { json: ingestCommitted(2) } });
    const stale = view(new Date(now.getTime() - 61 * 60_000), "/old");
    const fresh = view(new Date(now.getTime() - 59 * 60_000), "/new");
    const result = await insertRows(pageViews, newest, [stale, fresh], { token: "t", fetch: fake.fetch }, now);
    expect(result.committed).toBe(2);
    expect(result.late).toEqual([stale]);
    expect(result.early).toEqual([]);
    expect((fake.requests[0]?.body as unknown[] | undefined)?.length).toBe(2);
  });

  it("sends a row earlier than clockSkew and returns it in early", async () => {
    const fake = fakeFetch({ method: "POST", url: ENDPOINT, reply: { json: ingestCommitted(2) } });
    const ahead = view(new Date(now.getTime() + 6 * 60_000), "/ahead");
    const near = view(new Date(now.getTime() + 4 * 60_000), "/near");
    const result = await insertRows(pageViews, newest, [ahead, near], { token: "t", fetch: fake.fetch }, now);
    expect(result.early).toEqual([ahead]);
    expect(result.late).toEqual([]);
    expect((fake.requests[0]?.body as unknown[] | undefined)?.length).toBe(2);
  });

  it("refuses a row its Zod object refuses, before sending anything", async () => {
    const fake = fakeFetch({ method: "POST", url: ENDPOINT, reply: { json: ingestCommitted(1) } });
    const bad = { ...view(now), page: 42 };
    const error = await insertRows(
      pageViews,
      newest,
      [view(now), bad as never],
      { token: "t", fetch: fake.fetch },
      now,
    ).catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(BasinError);
    expect((error as BasinError).kind).toBe("invalid_row");
    expect((error as BasinError).message).toContain("Row 1 of pageViews is refused at page");
    expect(fake.requests).toEqual([]);
  });

  it("validates a union row against its own variant", async () => {
    const binding: StreamBinding & { sent: unknown[] } = {
      sent: [],
      send: async (records) => void binding.sent.push(...records),
    };
    const unionNewest = manifest.tables.interactions?.versions.at(-1) as TableVersion;
    const click = {
      tenantId: "acme",
      sessionId: "s1",
      occurredAt: now,
      eventType: "click",
      element: "#buy",
      page: "/pricing",
    };
    const result = await insertRows(interactions, unionNewest, [click], { bindings: { interactions: binding } }, now);
    expect(result.committed).toBe(1);
    expect(binding.sent).toEqual([encodeRow(interactions, click)]);
    expect((binding.sent[0] as Record<string, unknown>).file).toBeNull();
    const wrong = { ...click, element: undefined, file: "x.pdf" };
    await expect(
      insertRows(interactions, unionNewest, [wrong], { bindings: { interactions: binding } }, now),
    ).rejects.toMatchObject({ kind: "invalid_row" });
  });

  it("writes through a stream binding when the table has one, with no token", async () => {
    const sent: unknown[] = [];
    const result = await insertRows(
      pageViews,
      newest,
      [view(now)],
      { bindings: { pageViews: { send: async (records) => void sent.push(records) } } },
      now,
    );
    expect(result.committed).toBe(1);
    expect(sent).toHaveLength(1);
  });

  it("refuses to send with neither a binding nor a token", async () => {
    await expect(insertRows(pageViews, newest, [view(now)], {}, now)).rejects.toMatchObject({ kind: "refused" });
  });

  it("surfaces a failed ingest and validates the reply", async () => {
    const failing = fakeFetch({ method: "POST", url: ENDPOINT, reply: { status: 401, json: { success: false } } });
    await expect(
      insertRows(pageViews, newest, [view(now)], { token: "t", fetch: failing.fetch }, now),
    ).rejects.toMatchObject({ kind: "auth" });
    const odd = fakeFetch({
      method: "POST",
      url: ENDPOINT,
      reply: { json: { success: true, result: { committed: "all" } } },
    });
    await expect(
      insertRows(pageViews, newest, [view(now)], { token: "t", fetch: odd.fetch }, now),
    ).rejects.toMatchObject({ kind: "invalid_response" });
  });
});
