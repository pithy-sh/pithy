// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { z } from "zod";
import { BasinError } from "../error";
import { defineTable } from "../table/define";
import { pageViews, pageViewsDaily } from "../testing/exampleTables";
import { EMPTY_MANIFEST, parseManifest, schemaHash, versionHash, versionTableName } from "../versions/manifest";
import { liveStreams, localVersions, withEndpoints } from "./versions";

const ORIGIN = "http://127.0.0.1:4100";
const now = () => new Date("2026-12-01T00:00:00.000Z");
const none = async () => false;
const options = (exists: (namespace: string, table: string) => Promise<boolean> = none) => ({
  bucket: "local",
  origin: ORIGIN,
  exists,
  now,
});

const v1 = z
  .object({
    playerId: z.string().describe("The player."),
    occurredAt: z.date().describe("When."),
  })
  .describe("A game event.");
const v2 = v1.extend({ mode: z.string().nullable().describe("The mode.") }).describe("A game event.");
const events = (schema: typeof v1) =>
  defineTable({ name: "gameEvents", namespace: "games", schema, timeField: "occurredAt" });
const fixedEvents = (schema: typeof v1) =>
  defineTable({ name: "gameEvents", namespace: "games", schema, timeField: "occurredAt", stream: "fixed" });

describe("localVersions", () => {
  it("mints a derived table's version with no stream, sink or pipeline, named by its version hash", async () => {
    const manifest = await localVersions([pageViewsDaily], EMPTY_MANIFEST, options());
    const version = manifest.tables.pageViewsDaily?.versions[0];
    expect(version?.tableName).toBe(versionTableName("page_views_daily", await versionHash(pageViewsDaily)));
    expect(version).toMatchObject({ streamName: null, streamId: null, endpoint: null, sinkId: null, pipelineId: null });
    expect(liveStreams(manifest).size).toBe(0);
    expect(await localVersions([pageViewsDaily], manifest, options())).toEqual(manifest);
  });

  it("mints a version for a new table, named by its schema hash, with a stream that ingests at the emulator", async () => {
    const manifest = await localVersions([pageViews], EMPTY_MANIFEST, options());
    const hash = await schemaHash(pageViews.fields);
    const version = manifest.tables.pageViews?.versions[0];
    expect(manifest.tables.pageViews?.namespace).toBe("analytics");
    expect(version?.schemaHash).toBe(hash);
    expect(version?.tableName).toBe(versionTableName("page_views", hash));
    expect(version?.streamId).toMatch(/^[0-9a-f]{32}$/);
    expect(version?.endpoint).toBe(`${ORIGIN}/ingest/${version?.streamId}`);
    expect(version?.createdAt).toBe("2026-12-01T00:00:00.000Z");
    expect(parseManifest(manifest)).toEqual(manifest);
  });

  it("changes nothing for an unchanged schema, and gives the same ids every time", async () => {
    const first = await localVersions([pageViews], EMPTY_MANIFEST, options());
    const again = await localVersions([pageViews], first, options());
    expect(again).toEqual(first);
    expect(await localVersions([pageViews], EMPTY_MANIFEST, options())).toEqual(first);
  });

  it("mints a second version on a schema change and retires the first, keeping its table when it has rows", async () => {
    const first = await localVersions([events(v1)], EMPTY_MANIFEST, options());
    const second = await localVersions(
      [events(v2 as unknown as typeof v1)],
      first,
      options(async () => true),
    );
    const versions = second.tables.gameEvents?.versions ?? [];
    expect(versions).toHaveLength(2);
    expect(versions[0]).toMatchObject({
      tableName: first.tables.gameEvents?.versions[0]?.tableName,
      streamId: null,
      streamName: null,
      endpoint: null,
      sinkId: null,
      pipelineId: null,
    });
    expect(versions[1]?.streamId).not.toBeNull();
    expect(versions[1]?.fields.map((field) => field.name)).toContain("mode");
  });

  it("moves a reverted schema's version to newest, listing its table once and keeping when it was minted", async () => {
    const first = await localVersions([fixedEvents(v1)], EMPTY_MANIFEST, options());
    const later = { ...options(async () => true), now: () => new Date("2026-12-02T00:00:00.000Z") };
    const second = await localVersions([fixedEvents(v2 as unknown as typeof v1)], first, later);
    const reverted = await localVersions([fixedEvents(v1)], second, later);
    const [original] = first.tables.gameEvents?.versions ?? [];
    expect(reverted.tables.gameEvents?.versions.map((version) => version.tableName)).toEqual([
      second.tables.gameEvents?.versions[1]?.tableName,
      original?.tableName,
    ]);
    expect(reverted.tables.gameEvents?.versions[1]).toEqual(original);
  });

  it("keeps a stable-stream table's stream id across a schema change, recording no cutover time for its instant cutover", async () => {
    const first = await localVersions([events(v1)], EMPTY_MANIFEST, options());
    const second = await localVersions(
      [events(v2 as unknown as typeof v1)],
      first,
      options(async () => true),
    );
    const [older, newer] = second.tables.gameEvents?.versions ?? [];
    expect(newer?.streamId).toBe(first.tables.gameEvents?.versions[0]?.streamId);
    expect(newer).toMatchObject({ stream: "stable", cutoverAt: null, streamName: "games_game_events_stream" });
    expect(older).toMatchObject({ streamId: null, pipelineId: null });
    expect(newer?.pipelineId).not.toBe(first.tables.gameEvents?.versions[0]?.pipelineId);
  });

  it("refuses, as sync does, a stable-stream version that adds a required field, and a reverted schema", async () => {
    const first = await localVersions([events(v1)], EMPTY_MANIFEST, options());
    const stricter = v1.extend({ region: z.string().describe("The region.") }).describe("A game event.");
    await expect(localVersions([events(stricter as unknown as typeof v1)], first, options())).rejects.toThrow(
      /adds the required field region/,
    );
    const second = await localVersions(
      [events(v2 as unknown as typeof v1)],
      first,
      options(async () => true),
    );
    await expect(
      localVersions(
        [events(v1)],
        second,
        options(async () => true),
      ),
    ).rejects.toThrow(/matches an earlier version/);
  });

  it("keeps a structured stream for a version minted fixed, until its schema changes", async () => {
    const fixed = await localVersions([fixedEvents(v1)], EMPTY_MANIFEST, options());
    expect(await localVersions([events(v1)], fixed, options())).toEqual(fixed);
    const moved = await localVersions(
      [events(v2 as unknown as typeof v1)],
      fixed,
      options(async () => true),
    );
    expect(moved.tables.gameEvents?.versions[1]).toMatchObject({ stream: "stable" });
  });

  it("mints a version when a union's variant-only field is relaxed, and keeps a fixed union version until it changes", async () => {
    const union = (element: z.ZodType, stream?: "fixed") =>
      defineTable({
        name: "events",
        namespace: "games",
        timeField: "occurredAt",
        ...(stream === undefined ? {} : { stream }),
        schema: z.discriminatedUnion("kind", [
          z.object({ occurredAt: z.date().describe("When."), kind: z.literal("view").describe("A view.") }),
          z.object({ occurredAt: z.date().describe("When."), kind: z.literal("click").describe("A click."), element }),
        ]),
      });
    const strict = z.string().describe("The element.");
    const first = await localVersions([union(strict)], EMPTY_MANIFEST, options());
    const relaxed = await localVersions(
      [union(z.string().nullable().describe("The element."))],
      first,
      options(async () => true),
    );
    expect(relaxed.tables.events?.versions).toHaveLength(2);
    expect(relaxed.tables.events?.versions[1]?.variants?.required.click).not.toContain("element");
    const fixed = await localVersions([union(strict, "fixed")], EMPTY_MANIFEST, options());
    expect(await localVersions([union(strict)], fixed, options())).toEqual(fixed);
  });

  it("drops a superseded version whose table never received a row", async () => {
    const first = await localVersions([events(v1)], EMPTY_MANIFEST, options());
    const second = await localVersions([events(v2 as unknown as typeof v1)], first, options());
    expect(second.tables.gameEvents?.versions).toHaveLength(1);
  });

  it("keeps tables it was not given", async () => {
    const first = await localVersions([pageViews], EMPTY_MANIFEST, options());
    const second = await localVersions([events(v1)], first, options());
    expect(Object.keys(second.tables).sort()).toEqual(["gameEvents", "pageViews"]);
  });

  it("refuses two tables of one name, and a table that moved namespace", async () => {
    await expect(localVersions([pageViews, pageViews], EMPTY_MANIFEST, options())).rejects.toThrow(BasinError);
    const first = await localVersions([events(v1)], EMPTY_MANIFEST, options());
    const moved = defineTable({ name: "gameEvents", namespace: "elsewhere", schema: v1, timeField: "occurredAt" });
    await expect(localVersions([moved], first, options())).rejects.toThrow(/cannot move/);
  });
});

describe("withEndpoints", () => {
  it("points every live stream at this emulator's origin, leaving retired versions as they are", async () => {
    const first = await localVersions([events(v1)], EMPTY_MANIFEST, options());
    const second = await localVersions(
      [events(v2 as unknown as typeof v1)],
      first,
      options(async () => true),
    );
    const moved = withEndpoints(second, "http://127.0.0.1:5000");
    const versions = moved.tables.gameEvents?.versions ?? [];
    expect(versions[0]?.endpoint).toBeNull();
    expect(versions[1]?.endpoint).toBe(`http://127.0.0.1:5000/ingest/${versions[1]?.streamId}`);
  });
});

describe("liveStreams", () => {
  it("maps each live stream id to the table its rows land in", async () => {
    const manifest = await localVersions([pageViews], EMPTY_MANIFEST, options());
    const version = manifest.tables.pageViews?.versions[0];
    const streams = liveStreams(manifest);
    expect(streams.get(version?.streamId as string)).toEqual({
      table: "pageViews",
      namespace: "analytics",
      tableName: version?.tableName,
      fields: version?.fields,
      stable: { variants: undefined },
    });
    expect(streams.size).toBe(1);
  });
});
