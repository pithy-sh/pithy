// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BasinError } from "@pithy-sh/basin/src/error";
import type { TableWriter } from "@pithy-sh/basin/src/materialize/materialize";
import type { Fetch } from "@pithy-sh/basin/src/rest/http";
import { DAY } from "@pithy-sh/basin/src/table/define";
import { conversions, manifest, pageViews, version } from "@pithy-sh/basin/src/testing/exampleTables";
import { fakeFetch } from "@pithy-sh/basin/src/testing/fakeFetch";
import { memoryBasin } from "@pithy-sh/basin/src/testing/memoryBasin";
import { ACCOUNT, BUCKET, ingestCommitted } from "@pithy-sh/basin/src/testing/probe";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { LAKEHOUSE_ORIGIN_VAR } from "@pithy-sh/core/src/worker/identity";
import { describe, expect, test } from "vitest";
import { lakehouse } from "../capability";
import { defineLakehouse } from "../define/lakehouse";
import { startLocalLakehouses } from "../local/service";
import { EMPTY_LOCKFILE, withLockEntry } from "../lock/lockfile";
import { createLakehouse } from "../runtime/createLakehouse";
import { lakehouseSeedGroup, writeLakehouseSeed } from "./write";

const analytics = defineLakehouse({ name: "analytics", tables: [pageViews] });
const lock = withLockEntry(EMPTY_LOCKFILE, "staging", "analytics", {
  accountId: ACCOUNT,
  bucket: BUCKET,
  prefix: "shop_staging_analytics",
  versions: manifest,
});
const capability = lakehouse({ lakehouses: [analytics], lock });
const endpoint = "https://page_views__11111111-stream-id.ingest.cloudflare.com";
const now = () => new Date("2026-11-01T12:00:00.000Z");

const row = {
  tenantId: "site-1",
  sessionId: "s1",
  page: "/",
  pageType: "home",
  referrerHost: null,
  utmSource: null,
  occurredAt: new Date("2026-11-01T11:00:00.000Z"),
};

/** The payload a run refused with. A run that succeeds fails the test. */
async function refusal(work: Promise<unknown>): Promise<PithyError["payload"]> {
  try {
    await work;
  } catch (error) {
    return (error as PithyError).payload;
  }
  throw new Error("expected the run to be refused");
}

describe("writeLakehouseSeed", () => {
  test("validates against the table's Zod object and posts to the newest version's stream", async () => {
    const fake = fakeFetch({ method: "POST", url: endpoint, reply: { json: ingestCommitted(2) } });
    const group = lakehouseSeedGroup(analytics, "pageViews", [row, { ...row, sessionId: "s2" }]);
    const result = await writeLakehouseSeed(group, {
      capability,
      env: "staging",
      token: async () => "ci",
      fetch: fake.fetch,
      now,
    });
    expect(result).toEqual({ lakehouse: "analytics", table: "pageViews", rows: 2, written: 2, backfilled: 0 });
    expect(fake.requests[0]?.headers.authorization).toBe("Bearer ci");
    expect(fake.requests[0]?.body).toEqual([
      expect.objectContaining({ session_id: "s1", tenant_id: "site-1" }),
      expect.objectContaining({ session_id: "s2" }),
    ]);
  });

  test("a row the Zod object refuses refuses the group, and nothing is sent", async () => {
    const fake = fakeFetch();
    const group = { lakehouse: "analytics", table: "pageViews", rows: [{ ...row, page: 1 }] };
    const failure = await writeLakehouseSeed(group, {
      capability,
      env: "staging",
      token: async () => "ci",
      fetch: fake.fetch,
    }).catch((error: unknown) => error);
    expect((failure as PithyError).payload.code).toBe("lakehouse/invalid_row");
    expect(fake.requests).toEqual([]);
  });

  test("an environment with no synced version is skipped and says so", async () => {
    const fake = fakeFetch();
    const result = await writeLakehouseSeed(lakehouseSeedGroup(analytics, "pageViews", [row]), {
      capability,
      env: "prod",
      token: async () => {
        throw new Error("an unsynced environment asks for no credential");
      },
      fetch: fake.fetch,
    });
    expect(result).toEqual({ lakehouse: "analytics", table: "pageViews", rows: 1, written: 0, skipped: "not_synced" });
    expect(fake.requests).toEqual([]);
  });

  test("a table whose Zod object changed since the last sync is skipped as not synced, never sent to the old stream", async () => {
    const fake = fakeFetch();
    const before = pageViews.fields.filter((field) => field.name !== "utm_source");
    const stale = lakehouse({
      lakehouses: [analytics],
      lock: withLockEntry(EMPTY_LOCKFILE, "staging", "analytics", {
        accountId: ACCOUNT,
        bucket: BUCKET,
        prefix: "shop_staging_analytics",
        versions: {
          format: 1,
          tables: { pageViews: { namespace: "analytics", versions: [version("page_views__11111111", before)] } },
        },
      }),
    });
    const result = await writeLakehouseSeed(lakehouseSeedGroup(analytics, "pageViews", [row]), {
      capability: stale,
      env: "staging",
      token: async () => "ci",
      fetch: fake.fetch,
    });
    expect(result).toEqual({ lakehouse: "analytics", table: "pageViews", rows: 1, written: 0, skipped: "not_synced" });
    expect(fake.requests).toEqual([]);
  });

  test("a group naming a table the Worker does not compose is refused", async () => {
    const failure = await writeLakehouseSeed(
      { lakehouse: "analytics", table: "nope", rows: [] },
      { capability, env: "staging", token: async () => "ci" },
    ).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(PithyError);
    expect((failure as PithyError).payload.code).toBe("lakehouse/invalid_config");
  });
});

describe("writeLakehouseSeed, rows older than now - maxLateness", () => {
  const PAGE_VIEWS = "page_views__11111111";
  const pastRow = (sessionId: string, occurredAt: Date) => ({ ...row, sessionId, occurredAt });

  function basinAndStream() {
    const basin = memoryBasin();
    basin.createTable("analytics", PAGE_VIEWS, [
      { name: "occurred_at", type: "timestamp", required: true },
      { name: "page", type: "string", required: true },
      { name: "page_type", type: "string", required: true },
      { name: "referrer_host", type: "string", required: false },
      { name: "session_id", type: "string", required: true },
      { name: "tenant_id", type: "string", required: true },
      { name: "utm_source", type: "string", required: false },
    ]);
    const posted: unknown[] = [];
    const fetch: Fetch = async (url, init = {}) => {
      if (String(url) !== endpoint) return basin.fetch(url, init);
      const body = JSON.parse(String(init.body)) as unknown[];
      posted.push(...body);
      return Response.json(ingestCommitted(body.length));
    };
    return { basin, posted, fetch };
  }

  test("go through backfill into their own days on Basin, with the credential and the lockfile's bucket, and newer rows to the stream", async () => {
    const { basin, posted, fetch } = basinAndStream();
    const group = lakehouseSeedGroup(analytics, "pageViews", [
      pastRow("old-1", new Date("2026-10-29T09:00:00.000Z")),
      pastRow("old-2", new Date("2026-10-30T09:00:00.000Z")),
      row,
    ]);
    const result = await writeLakehouseSeed(group, { capability, env: "staging", token: async () => "ci", fetch, now });
    expect(result).toEqual({ lakehouse: "analytics", table: "pageViews", rows: 3, written: 3, backfilled: 2 });
    expect(posted).toEqual([expect.objectContaining({ session_id: "s1" })]);
    const stored = (await basin.rows("analytics", PAGE_VIEWS))
      .map((one) => `${one.session_id}@${(one.__ingest_ts as Date).toISOString().slice(0, 10)}`)
      .sort();
    expect(stored).toEqual(["old-1@2026-10-29", "old-2@2026-10-30"]);
    const catalog = basin.requests.filter((request) =>
      request.url.startsWith("https://catalog.cloudflarestorage.com/"),
    );
    expect(catalog.length).toBeGreaterThan(0);
    expect(catalog.every((request) => request.url.includes(`/${ACCOUNT}/${BUCKET}`))).toBe(true);
    expect(catalog.every((request) => request.headers.authorization === "Bearer ci")).toBe(true);
  });

  test("a backfill the sink has not made a table for yet keeps Basin's reason, and reports the newer rows already posted", async () => {
    const basin = memoryBasin();
    const posted: unknown[] = [];
    const fetch: Fetch = async (url, init = {}) => {
      if (String(url) !== endpoint) return basin.fetch(url, init);
      const body = JSON.parse(String(init.body)) as unknown[];
      posted.push(...body);
      return Response.json(ingestCommitted(body.length));
    };
    const group = lakehouseSeedGroup(analytics, "pageViews", [
      pastRow("old-1", new Date("2026-10-29T09:00:00.000Z")),
      row,
    ]);
    const failure = await writeLakehouseSeed(group, {
      capability,
      env: "staging",
      token: async () => "ci",
      fetch,
      now,
    }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(PithyError);
    const payload = (failure as PithyError).payload;
    expect(payload.code).toBe("core/precondition_failed");
    expect(payload.message).toContain("pageViews has no storage on Basin yet");
    expect(payload.message).toContain("1 newer row was already posted to the stream");
    expect(payload.action).toBe(
      "Seed again once the recent rows this seed posted have landed, about two minutes on Cloudflare's measured timing.",
    );
    expect(payload.detail).toContain("page_views__11111111 has no table yet");
    expect(payload.action).not.toContain("insert through the live path");
    expect(posted).toEqual([expect.objectContaining({ session_id: "s1" })]);
  });

  /** A stream that records what is posted to it, over a Basin with no table for the newest version yet. */
  function noTableYet() {
    const basin = memoryBasin();
    const posted: unknown[] = [];
    const fetch: Fetch = async (url, init = {}) => {
      if (String(url) !== endpoint) return basin.fetch(url, init);
      posted.push(...(JSON.parse(String(init.body)) as unknown[]));
      return Response.json(ingestCommitted(1));
    };
    return { posted, fetch };
  }

  test("a group of only old rows on a fixed stream posts nothing live, so its rerun is refused the same way, until something posts a recent row", async () => {
    const { posted, fetch } = noTableYet();
    const group = lakehouseSeedGroup(analytics, "pageViews", [pastRow("old-1", new Date("2026-10-29T09:00:00.000Z"))]);
    const run = () =>
      refusal(writeLakehouseSeed(group, { capability, env: "staging", token: async () => "ci", fetch, now }));
    for (const payload of [await run(), await run()]) {
      expect(payload).toMatchObject({ code: "core/precondition_failed", status: 412 });
      expect(payload.message).toBe(
        "pageViews has no storage on Basin yet, so its older rows cannot go into their own days.",
      );
      expect(payload.action).toBe(
        "This table's fixed stream gets no marker row: send a recent row first, in the group or through the app, then seed again once it has landed.",
      );
      expect(payload.detail).toContain("a fixed stream's sink commits only live rows");
    }
    expect(posted).toEqual([]);
  });

  test("a group of only old rows on a stable stream waits for the marker row the sync sent, and names a recent row for a version synced before markers", async () => {
    const { posted, fetch } = noTableYet();
    const stable = withLockEntry(EMPTY_LOCKFILE, "staging", "analytics", {
      accountId: ACCOUNT,
      bucket: BUCKET,
      prefix: "shop_staging_analytics",
      versions: {
        ...manifest,
        tables: {
          ...manifest.tables,
          pageViews: {
            namespace: "analytics",
            versions: [{ ...version(PAGE_VIEWS, pageViews.fields), stream: "stable" }],
          },
        },
      },
    });
    const group = lakehouseSeedGroup(analytics, "pageViews", [pastRow("old-1", new Date("2026-10-29T09:00:00.000Z"))]);
    const payload = await refusal(
      writeLakehouseSeed(group, {
        capability: lakehouse({ lakehouses: [analytics], lock: stable }),
        env: "staging",
        token: async () => "ci",
        fetch,
        now,
      }),
    );
    expect(payload).toMatchObject({ code: "core/precondition_failed", status: 412 });
    expect(payload.message).toBe(
      "pageViews has no storage on Basin yet, so its older rows cannot go into their own days.",
    );
    expect(payload.action).toBe(
      "Seed again once the marker row the sync sent has landed, about two minutes on Cloudflare's measured timing. A version synced before markers has none: send a recent row first, in the group or through the app.",
    );
    expect(payload.detail).toContain("sync() sends a marker row through the stream when it mints a version");
    expect(posted).toEqual([]);
  });

  test("a backfill Basin refuses the credential for points at signing in again, never at the runtime token", async () => {
    const writer: TableWriter = {
      replaceWindow: async () => {
        throw new Error("a seed replaces no window");
      },
      backfillDay: async () => {
        throw new BasinError("auth", "catalog refused the token", { status: 403 });
      },
      clearDay: async () => {
        throw new BasinError("auth", "catalog refused the token", { status: 403 });
      },
    };
    const group = lakehouseSeedGroup(analytics, "pageViews", [pastRow("old-1", new Date("2026-10-29T09:00:00.000Z"))]);
    const failure = await writeLakehouseSeed(group, {
      capability,
      env: "staging",
      token: async () => "ci",
      writer,
      now,
    }).catch((error: unknown) => error);
    const payload = (failure as PithyError).payload;
    expect(payload.code).toBe("core/upstream_failed");
    expect(payload.action).not.toContain("runtime");
    expect(payload.action).toContain("cloudflare connect");

    const inCi = await refusal(
      writeLakehouseSeed(group, { capability, env: "staging", token: async () => "ci", credential: "ci", writer, now }),
    );
    expect(inCi.action).not.toContain("cloudflare connect");
    expect(inCi.action).toContain("token rotate");
    expect(inCi.action).toContain("ci-system");
  });

  test("a stream that refuses the credential points at the seed's own credential, never at the runtime token", async () => {
    const fetch: Fetch = async () =>
      Response.json({ success: false, errors: [{ code: 10000, message: "Authentication error" }] }, { status: 403 });
    const group = lakehouseSeedGroup(analytics, "pageViews", [row]);
    const seed = (credential?: "session" | "ci") =>
      refusal(
        writeLakehouseSeed(group, {
          capability,
          env: "staging",
          token: async () => "ci",
          fetch,
          now,
          ...(credential === undefined ? {} : { credential }),
        }),
      );
    const local = await seed();
    expect(local.code).toBe("core/upstream_failed");
    expect(local.action).not.toContain("runtime");
    expect(local.action).toContain("cloudflare connect");
    const inCi = await seed("ci");
    expect(inCi.action).not.toContain("runtime");
    expect(inCi.action).not.toContain("cloudflare connect");
    expect(inCi.action).toContain("ci-system");
  });

  test("a group the Zod object refuses sends nothing, old rows included", async () => {
    const { basin, posted, fetch } = basinAndStream();
    const group = {
      lakehouse: "analytics",
      table: "pageViews",
      rows: [pastRow("old-1", new Date("2026-10-29T09:00:00.000Z")), { ...row, page: 1 }],
    };
    const failure = await writeLakehouseSeed(group, {
      capability,
      env: "staging",
      token: async () => "ci",
      fetch,
      now,
    }).catch((error: unknown) => error);
    expect((failure as PithyError).payload.code).toBe("lakehouse/invalid_row");
    expect(posted).toEqual([]);
    expect(basin.requests).toEqual([]);
  });
});

describe("writeLakehouseSeed into a local lakehouse", () => {
  test("posts to the service's newest local version with its token, reading neither the lockfile nor the token", async () => {
    const project = mkdtempSync(join(tmpdir(), "lakehouse-seed-"));
    const service = await startLocalLakehouses({ persistTo: join(project, ".wrangler", "state"), now });
    try {
      await service.sync([analytics]);
      const result = await writeLakehouseSeed(
        lakehouseSeedGroup(analytics, "pageViews", [row, { ...row, sessionId: "s2" }]),
        {
          capability: lakehouse({ lakehouses: [analytics] }),
          env: "dev",
          token: async () => {
            throw new Error("the account token was read");
          },
          local: { origin: service.origin, token: service.token },
          now,
        },
      );
      expect(result).toEqual({ lakehouse: "analytics", table: "pageViews", rows: 2, written: 2, backfilled: 0 });
      const surface = createLakehouse({ ENVIRONMENT: "dev", [LAKEHOUSE_ORIGIN_VAR]: service.devVar }, analytics, {
        lock: EMPTY_LOCKFILE,
        token: async () => "unused",
      });
      const rows = await surface.pageViews
        .query()
        .select("sessionId")
        .where("tenantId", "=", "site-1")
        .where("occurredAt", ">=", new Date("2026-11-01T00:00:00.000Z"))
        .where("occurredAt", "<", new Date("2026-11-02T00:00:00.000Z"))
        .orderBy("sessionId")
        .execute();
      expect(rows).toEqual([{ sessionId: "s1" }, { sessionId: "s2" }]);
    } finally {
      await service.close();
      rmSync(project, { recursive: true, force: true });
    }
  });

  test("backfills past-dated rows into their own local days, so a past-window read sees them, and a rerun into a keyed table leaves one copy", async () => {
    const NOW = new Date("2026-12-02T12:00:00.000Z");
    const NOV_1 = new Date("2026-11-01T00:00:00.000Z");
    const shop = defineLakehouse({ name: "analytics", tables: [conversions] });
    const conversion = (eventId: string, occurredAt: Date) => ({
      eventId,
      tenantId: "acme",
      sessionId: "s1",
      goal: "signup",
      revenue: null,
      occurredAt,
    });
    const project = mkdtempSync(join(tmpdir(), "lakehouse-seed-"));
    const service = await startLocalLakehouses({ persistTo: join(project, ".wrangler", "state"), now: () => NOW });
    try {
      await service.sync([shop]);
      const group = lakehouseSeedGroup(shop, "conversions", [
        conversion("e1", new Date(NOV_1.getTime() + 9 * 3_600_000)),
        conversion("e2", new Date(NOV_1.getTime() + DAY + 9 * 3_600_000)),
        conversion("live", NOW),
      ]);
      const seed = () =>
        writeLakehouseSeed(group, {
          capability: lakehouse({ lakehouses: [shop] }),
          env: "dev",
          token: async () => {
            throw new Error("the account token was read");
          },
          local: { origin: service.origin, token: service.token },
          now: () => NOW,
        });
      const once = { lakehouse: "analytics", table: "conversions", rows: 3, written: 3, backfilled: 2 };
      expect(await seed()).toEqual(once);
      expect(await seed()).toEqual(once);

      const surface = createLakehouse({ ENVIRONMENT: "dev", [LAKEHOUSE_ORIGIN_VAR]: service.devVar }, shop, {
        lock: EMPTY_LOCKFILE,
        token: async () => "unused",
        now: () => NOW,
      });
      const read = (from: Date, to: Date) =>
        surface.conversions
          .query()
          .select("eventId")
          .where("tenantId", "=", "acme")
          .where("occurredAt", ">=", from)
          .where("occurredAt", "<", to)
          .orderBy("eventId")
          .execute();
      expect(await read(NOV_1, new Date(NOV_1.getTime() + DAY))).toEqual([{ eventId: "e1" }]);
      expect(await read(NOV_1, new Date(NOV_1.getTime() + 2 * DAY))).toEqual([{ eventId: "e1" }, { eventId: "e2" }]);
    } finally {
      await service.close();
      rmSync(project, { recursive: true, force: true });
    }
  });
});
