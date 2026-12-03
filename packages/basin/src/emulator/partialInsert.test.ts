// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from "vitest";
import { createBasin } from "../basin";
import { BasinError } from "../error";
import type { Fetch } from "../rest/http";
import { pageViews } from "../testing/exampleTables";
import { type BasinEmulator, startBasinEmulator } from "./emulator";

let running: BasinEmulator | undefined;

afterEach(async () => {
  await running?.close();
  running = undefined;
});

const clock = () => new Date("2026-12-01T10:05:00.000Z");
const padding = "/".padEnd(1024 * 1024, "x");
/** Ten rows of about 1 MB, so one insert goes as four requests: three rows, three, three and one. */
const rows = Array.from({ length: 10 }, (_, index) => ({
  tenantId: "acme",
  sessionId: `s${index}`,
  page: padding,
  pageType: "docs",
  referrerHost: null,
  utmSource: null,
  occurredAt: new Date("2026-12-01T10:00:00.000Z"),
}));

/** The global fetch, with a fault on the second ingest request. */
function faultOnSecond(fault: (input: string, init?: RequestInit) => Promise<Response>): Fetch {
  let ingests = 0;
  return async (input, init) => {
    if (init?.method === "POST" && input.includes("/ingest/")) {
      ingests += 1;
      if (ingests === 2) return fault(input, init);
    }
    return fetch(input, init);
  };
}

async function setUp(fetcher: Fetch) {
  running = await startBasinEmulator({ ephemeral: true, now: clock });
  const versions = await running.sync([pageViews]);
  const options = { tables: [pageViews], versions, sql: running.sql, now: clock };
  return {
    faulty: createBasin({ ...options, ingest: { token: running.token, fetch: fetcher } }),
    healthy: createBasin({ ...options, ingest: { token: running.token } }),
  };
}

async function copiesBySession(basin: ReturnType<typeof createBasin<[typeof pageViews]>>) {
  const stored = await basin.db
    .selectFrom("pageViews")
    .select(["sessionId", (eb) => eb.fn.countAll<number>().as("copies")])
    .where("tenantId", "=", "acme")
    .where("occurredAt", ">=", new Date("2026-12-01T00:00:00.000Z"))
    .where("occurredAt", "<", new Date("2026-12-02T00:00:00.000Z"))
    .groupBy("sessionId")
    .execute();
  return Object.fromEntries(stored.map((row) => [row.sessionId, Number(row.copies)]));
}

const once = Object.fromEntries(rows.map((row) => [row.sessionId, 1]));

async function partOf(work: Promise<unknown>) {
  const error = await work.catch((thrown: unknown) => thrown);
  expect(error).toBeInstanceOf(BasinError);
  return (error as BasinError).partial as NonNullable<BasinError["partial"]>;
}

describe("a split insert that fails on a middle request, against the emulator", () => {
  it("stores every row once when only the rows not sent are sent again after a refusal", async () => {
    const { faulty, healthy } = await setUp(
      faultOnSecond(async () => Response.json({ success: false, errors: [{ message: "refused" }] }, { status: 400 })),
    );
    const partial = await partOf(faulty.insert("pageViews", rows));
    expect(partial.committed).toEqual(rows.slice(0, 3));
    expect(partial.unknown).toEqual([]);
    expect(partial.notSent).toEqual(rows.slice(3));

    await healthy.insert("pageViews", partial.notSent as typeof rows);
    expect(await copiesBySession(healthy)).toEqual(once);
  });

  it("stores every row once when a gateway page answered a request that landed, and only the rows not sent go again", async () => {
    const { faulty, healthy } = await setUp(
      faultOnSecond(async (input, init) => {
        await fetch(input, init);
        return new Response("<html>bad gateway</html>", { status: 502 });
      }),
    );
    const partial = await partOf(faulty.insert("pageViews", rows));
    expect(partial.committed).toEqual(rows.slice(0, 3));
    expect(partial.unknown).toEqual(rows.slice(3, 6));
    expect(partial.notSent).toEqual(rows.slice(6));

    await healthy.insert("pageViews", partial.notSent as typeof rows);
    expect(await copiesBySession(healthy)).toEqual(once);
  });

  it("stores every row once when a request landed but its reply was lost, and only the rows not sent go again", async () => {
    const { faulty, healthy } = await setUp(
      faultOnSecond(async (input, init) => {
        await fetch(input, init);
        throw new TypeError("fetch failed");
      }),
    );
    const partial = await partOf(faulty.insert("pageViews", rows));
    expect(partial.committed).toEqual(rows.slice(0, 3));
    expect(partial.unknown).toEqual(rows.slice(3, 6));
    expect(partial.notSent).toEqual(rows.slice(6));

    await healthy.insert("pageViews", partial.notSent as typeof rows);
    expect(await copiesBySession(healthy)).toEqual(once);
  });
});
