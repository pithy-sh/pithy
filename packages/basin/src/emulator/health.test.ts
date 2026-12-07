// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createBasin } from "../basin";
import { main } from "../bin/main";
import { HOUR, MINUTE } from "../table/define";
import { conversions, pageViews } from "../testing/exampleTables";
import { type BasinEmulator, type EmulatorOptions, startBasinEmulator } from "./emulator";

const NOW = new Date("2026-12-02T12:00:00.000Z");
const watched = { ...conversions, staleAfter: 2 * HOUR };

let running: BasinEmulator | undefined;
let clock = NOW;

afterEach(async () => {
  await running?.close();
  running = undefined;
  clock = NOW;
});

async function started(options: EmulatorOptions = {}) {
  const emulator = await startBasinEmulator({ ephemeral: true, now: () => clock, ...options });
  running = emulator;
  const versions = await emulator.sync([watched, pageViews]);
  const basin = createBasin({
    tables: [watched, pageViews],
    versions,
    sql: emulator.sql,
    ingest: { token: emulator.token },
    writer: emulator.writer,
    snapshots: emulator.snapshots,
    now: () => clock,
  });
  return { emulator, basin };
}

const conversion = (eventId: string, occurredAt: Date) => ({
  eventId,
  tenantId: "acme",
  sessionId: "s1",
  goal: "signup",
  revenue: null,
  occurredAt,
});

const view = (occurredAt: Date) => ({
  tenantId: "acme",
  sessionId: "s1",
  page: "/",
  pageType: "home",
  referrerHost: null,
  utmSource: null,
  occurredAt,
});

describe("health on the local Basin", () => {
  it("reports no table before the first rows land, then each landing as the sink's last commit", async () => {
    const { basin } = await started();
    expect((await basin.health()).map(({ name, state }) => ({ name, state }))).toEqual([
      { name: "conversions", state: "no-table" },
      { name: "pageViews", state: "no-table" },
    ]);

    await basin.insert("conversions", [conversion("e1", NOW)]);
    clock = new Date(NOW.getTime() + 30 * MINUTE);
    await basin.insert("pageViews", [view(clock)]);
    clock = new Date(NOW.getTime() + HOUR);
    const report = await basin.health();
    expect(
      report.map(({ name, state, ageMs, lastAppendAt, stale }) => ({ name, state, ageMs, lastAppendAt, stale })),
    ).toEqual([
      { name: "conversions", state: "fresh", ageMs: HOUR, lastAppendAt: NOW, stale: false },
      {
        name: "pageViews",
        state: "fresh",
        ageMs: 30 * MINUTE,
        lastAppendAt: new Date(NOW.getTime() + 30 * MINUTE),
        stale: false,
      },
    ]);
  });

  it("goes stale past staleAfter, and a backfill does not make it fresh again", async () => {
    const { basin } = await started();
    await basin.insert("conversions", [conversion("e1", NOW)]);
    clock = new Date(NOW.getTime() + 3 * HOUR);
    await basin.backfill("conversions", [conversion("old", new Date("2026-11-01T09:00:00.000Z"))]);
    const [entry, quiet] = await basin.health();
    expect(entry).toMatchObject({ state: "stale", stale: true, ageMs: 3 * HOUR, staleAfterMs: 2 * HOUR });
    expect(quiet).toMatchObject({ name: "pageViews", state: "no-table", stale: false });
  });

  it("bounds the last sink commit by the oldest snapshot when none left is a sink's, and goes stale past staleAfter", async () => {
    const { basin } = await started({ backfillMakesTables: true });
    await basin.backfill("conversions", [conversion("old", new Date("2026-11-01T09:00:00.000Z"))]);
    const [entry] = await basin.health();
    expect(entry).toMatchObject({
      state: "no-append",
      lastAppendAt: undefined,
      lastAppendBefore: NOW,
      ageMs: 0,
      stale: false,
    });
    clock = new Date(NOW.getTime() + 3 * HOUR);
    const [later] = await basin.health();
    expect(later).toMatchObject({ state: "stale", lastAppendBefore: NOW, ageMs: 3 * HOUR, stale: true });
  });

  describe("a commit by a writer or a deleter, never the sink's", () => {
    const OLD_DAY = new Date("2026-11-01T00:00:00.000Z");
    const NEXT_DAY = new Date("2026-11-02T00:00:00.000Z");
    const oldRow = (eventId: string) => ({
      event_id: eventId,
      tenant_id: "acme",
      session_id: "s1",
      goal: "signup",
      revenue: null,
      occurred_at: "2026-11-01T09:00:00.000Z",
    });

    async function landed(options: EmulatorOptions = {}) {
      const { emulator, basin } = await started(options);
      await basin.insert("conversions", [conversion("e1", NOW)]);
      const tableName = emulator.versions.tables.conversions?.versions.at(-1)?.tableName as string;
      const logged = async () => (await emulator.snapshots.snapshots("analytics", tableName)) ?? [];
      return { emulator, basin, tableName, logged };
    }

    async function lastAppendKept(basin: Awaited<ReturnType<typeof started>>["basin"]) {
      const [entry] = await basin.health();
      expect(entry).toMatchObject({ state: "fresh", lastAppendAt: NOW, ageMs: HOUR, stale: false });
    }

    it("logs a delete as delete, unmarked, and keeps the sink's last append", async () => {
      const { emulator, basin, tableName, logged } = await landed();
      clock = new Date(NOW.getTime() + HOUR);
      const result = await emulator.deleter.deleteRows("analytics", tableName, { equals: { event_id: "e1" } });
      expect(result.deletedRows).toBe(1);
      expect((await logged()).at(-1)?.summary).toEqual({ operation: "delete" });
      await lastAppendKept(basin);
    });

    it("logs a window's replacement as overwrite, unmarked, and keeps the sink's last append", async () => {
      const { emulator, basin, tableName, logged } = await landed();
      clock = new Date(NOW.getTime() + HOUR);
      const result = await emulator.writer.replaceWindow(
        "analytics",
        tableName,
        { timeColumn: "occurred_at", from: OLD_DAY, to: NEXT_DAY, equals: {} },
        [oldRow("w1")],
      );
      expect(result.writtenRows).toBe(1);
      expect((await logged()).at(-1)?.summary).toEqual({ operation: "overwrite" });
      await lastAppendKept(basin);
    });

    it("logs a backfill that replaces rows as overwrite, marked as a backfill, and keeps the sink's last append", async () => {
      const { basin, logged } = await landed();
      await basin.backfill("conversions", [conversion("old", new Date("2026-11-01T09:00:00.000Z"))]);
      clock = new Date(NOW.getTime() + HOUR);
      await basin.backfill("conversions", [
        { ...conversion("old", new Date("2026-11-01T09:00:00.000Z")), goal: "trial" },
      ]);
      expect((await logged()).map((snapshot) => snapshot.summary)).toEqual([
        { operation: "append" },
        { operation: "append", "basin.backfill": "true" },
        { operation: "overwrite", "basin.backfill": "true" },
      ]);
      await lastAppendKept(basin);
    });

    it("logs an older version's cleared day as delete, marked as a backfill, and keeps the sink's last append", async () => {
      const { emulator, basin, tableName, logged } = await landed();
      await basin.backfill("conversions", [conversion("old", new Date("2026-11-01T09:00:00.000Z"))]);
      clock = new Date(NOW.getTime() + HOUR);
      const result = await emulator.writer.clearDay(
        "analytics",
        tableName,
        { timeColumn: "occurred_at", from: OLD_DAY, to: NEXT_DAY, key: ["event_id"] },
        [oldRow("old")],
      );
      expect(result.clearedRows).toBe(1);
      expect((await logged()).at(-1)?.summary).toEqual({ operation: "delete", "basin.backfill": "true" });
      await lastAppendKept(basin);
    });

    it("logs nothing for a dry run that would clear a day, and keeps the sink's last append", async () => {
      const { emulator, basin, tableName, logged } = await landed();
      await basin.backfill("conversions", [conversion("old", new Date("2026-11-01T09:00:00.000Z"))]);
      const before = await logged();
      clock = new Date(NOW.getTime() + HOUR);
      const result = await emulator.writer.clearDay(
        "analytics",
        tableName,
        { timeColumn: "occurred_at", from: OLD_DAY, to: NEXT_DAY, key: ["event_id"] },
        [oldRow("old")],
        { dryRun: true },
      );
      expect(result).toMatchObject({ clearedRows: 1, attempts: 0 });
      expect(await logged()).toEqual(before);
      await lastAppendKept(basin);
    });
  });

  it("counts a row that lands through the ingest route, as a Worker's HTTP send does", async () => {
    const { emulator, basin } = await started();
    const endpoint = emulator.versions.tables.pageViews?.versions.at(-1)?.endpoint as string;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { authorization: `Bearer ${emulator.token}`, "content-type": "application/json" },
      body: JSON.stringify([
        {
          value: {
            tenant_id: "acme",
            session_id: "s1",
            page: "/",
            page_type: "home",
            referrer_host: null,
            utm_source: null,
            occurred_at: NOW.toISOString(),
          },
        },
      ]),
    });
    expect(response.ok).toBe(true);
    const [, entry] = await basin.health();
    expect(entry).toMatchObject({ name: "pageViews", state: "fresh", lastAppendAt: NOW });
  });

  it("answers basin health the same way, exiting 1 once a declared table is stale", async () => {
    const { emulator, basin } = await started();
    await basin.insert("conversions", [conversion("e1", NOW)]);
    const dir = await mkdtemp(join(tmpdir(), "basin-health-"));
    try {
      await writeFile(join(dir, "basin.versions.json"), JSON.stringify(emulator.versions));
      const out: string[] = [];
      const run = () =>
        main(["health", "--tables", "./tables.ts", "--versions", "basin.versions.json", "--bucket", emulator.bucket], {
          env: { CLOUDFLARE_ACCOUNT_ID: emulator.accountId, CLOUDFLARE_API_TOKEN: emulator.token },
          cwd: dir,
          out: (line) => void out.push(line),
          err: (line) => void out.push(line),
          load: async () => ({ watched, pageViews }),
          snapshots: () => emulator.snapshots,
          now: () => clock,
        });
      clock = new Date(NOW.getTime() + HOUR);
      expect(await run()).toBe(0);
      expect(out.at(-1)).toBe("Nothing stale.");
      out.length = 0;
      clock = new Date(NOW.getTime() + 3 * HOUR);
      expect(await run()).toBe(1);
      expect(out.at(-1)).toBe("Stale: conversions.");
      expect(out[1]).toBe("conversions  2026-12-02T12:00:00.000Z  3h   2h           stale");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
