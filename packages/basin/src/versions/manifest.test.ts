// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { z } from "zod";
import { BasinError } from "../error";
import type { StreamField } from "../pipelines/client";
import { defineTable } from "../table/define";
import { version } from "../testing/exampleTables";
import { EMPTY_MANIFEST, manifestHash, parseManifest, schemaHash, versionHash, versionTableName } from "./manifest";

const FIELDS: StreamField[] = [
  { name: "id", type: "string", required: true },
  { name: "ts", type: "timestamp", required: true },
];

describe("schemaHash", () => {
  it("is stable for the same schema, whatever order keys were written in", async () => {
    const reordered = FIELDS.map(
      (field) => ({ required: field.required, type: field.type, name: field.name }) as StreamField,
    );
    expect(await schemaHash(FIELDS)).toBe(await schemaHash(reordered));
    expect(await schemaHash(FIELDS)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("changes when a column, a type or nullability changes", async () => {
    const base = await schemaHash(FIELDS);
    expect(await schemaHash([...FIELDS, { name: "mode", type: "string", required: false }])).not.toBe(base);
    expect(await schemaHash([{ ...FIELDS[0], type: "int64" } as StreamField, FIELDS[1] as StreamField])).not.toBe(base);
    expect(await schemaHash([{ ...FIELDS[0], required: false } as StreamField, FIELDS[1] as StreamField])).not.toBe(
      base,
    );
  });
});

describe("versionHash", () => {
  const Row = z
    .object({ id: z.string().describe("The row."), at: z.date().describe("When."), seen: z.date().describe("Seen.") })
    .describe("One row.");
  const table = (options: { derived?: boolean; timeField?: "at" | "seen" } = {}) =>
    defineTable({
      name: "rows",
      namespace: "analytics",
      schema: Row,
      timeField: options.timeField ?? "at",
      ...options,
    });

  it("is the schema hash for a table a stream writes, so no existing version is renamed", async () => {
    expect(await versionHash(table())).toBe(await schemaHash(table().fields));
  });

  it("differs for a derived table with the same columns, and with its time field, which its partitioning follows", async () => {
    const stream = await versionHash(table());
    const derived = await versionHash(table({ derived: true }));
    expect(derived).not.toBe(stream);
    expect(await versionHash(table({ derived: true, timeField: "seen" }))).not.toBe(derived);
    expect(await versionHash(table({ derived: true }))).toBe(derived);
  });

  const union = (element: z.ZodType, stream?: "stable" | "fixed") =>
    defineTable({
      name: "events",
      namespace: "analytics",
      timeField: "at",
      ...(stream === undefined ? {} : { stream }),
      schema: z.discriminatedUnion("kind", [
        z.object({ at: z.date().describe("When."), kind: z.literal("view").describe("A view.") }),
        z.object({ at: z.date().describe("When."), kind: z.literal("click").describe("A click."), element }),
      ]),
    });
  const strict = z.string().describe("The element.");
  const relaxed = z.string().nullable().describe("The element.");

  it("covers a stable-stream union table's per-variant required columns, which its pipeline guards", async () => {
    expect(union(relaxed).fields).toEqual(union(strict).fields);
    expect(await versionHash(union(relaxed))).not.toBe(await versionHash(union(strict)));
    expect(await versionHash(union(strict))).toBe(await versionHash(union(strict)));
  });

  it("is the schema hash for a fixed-stream union table, whose pipeline guards nothing", async () => {
    expect(await versionHash(union(strict, "fixed"))).toBe(await schemaHash(union(strict, "fixed").fields));
  });
});

describe("manifestHash", () => {
  const union = (stream?: "fixed") =>
    defineTable({
      name: "events",
      namespace: "analytics",
      timeField: "at",
      ...(stream === undefined ? {} : { stream }),
      schema: z.discriminatedUnion("kind", [
        z.object({ at: z.date().describe("When."), kind: z.literal("view").describe("A view.") }),
        z.object({
          at: z.date().describe("When."),
          kind: z.literal("click").describe("A click."),
          element: z.string().describe("The element."),
        }),
      ]),
    });

  it("is the version hash for a new table, and for one whose newest version is on the stable stream", async () => {
    expect(await manifestHash(union(), undefined)).toBe(await versionHash(union()));
    const stable = { ...version("events__aaaaaaaa", union().fields), stream: "stable" as const };
    expect(await manifestHash(union(), { ...stable, schemaHash: await schemaHash(union().fields) })).toBe(
      await versionHash(union()),
    );
  });

  it("keeps a structured-stream version's hash while its fields match, so the table moves only at its next change", async () => {
    const fixed = { ...version("events__aaaaaaaa", union().fields), schemaHash: await schemaHash(union().fields) };
    expect(await manifestHash(union(), fixed)).toBe(fixed.schemaHash);
    expect(await manifestHash(union(), { ...fixed, schemaHash: "0".repeat(64) })).toBe(await versionHash(union()));
  });
});

describe("versionTableName", () => {
  it("names the table with the first eight hex of the hash", () => {
    expect(versionTableName("page_views", "a3f19c2d00000000")).toBe("page_views__a3f19c2d");
  });
});

describe("parseManifest", () => {
  it("round-trips a manifest", () => {
    const manifest = {
      format: 1,
      tables: {
        pageViews: {
          namespace: "analytics",
          versions: [
            {
              schemaHash: "a".repeat(64),
              tableName: "page_views__aaaaaaaa",
              fields: FIELDS,
              streamName: null,
              streamId: null,
              endpoint: null,
              sinkId: null,
              pipelineId: null,
              createdAt: "2026-12-02T00:00:00.000Z",
            },
          ],
        },
      },
    };
    expect(parseManifest(JSON.parse(JSON.stringify(manifest)))).toEqual(manifest);
    expect(parseManifest(EMPTY_MANIFEST)).toEqual(EMPTY_MANIFEST);
  });

  it("parses a stable version's stream mode, cutover and variants, and an older manifest without them", () => {
    const stable = {
      schemaHash: "a".repeat(64),
      tableName: "events__aaaaaaaa",
      fields: [],
      streamName: "p_a_events_stream",
      streamId: "s1",
      endpoint: "https://s1.ingest.cloudflare.com",
      sinkId: "k1",
      pipelineId: "p1",
      createdAt: "2026-12-02T00:00:00.000Z",
      stream: "stable",
      cutoverAt: "2026-12-02T01:00:00.000Z",
      variants: { column: "kind", required: { click: ["element", "kind"] } },
    };
    const parsed = parseManifest({ format: 1, tables: { events: { namespace: "a", versions: [stable] } } });
    expect(parsed.tables.events?.versions[0]).toEqual(stable);
    expect(() =>
      parseManifest({ format: 1, tables: { events: { namespace: "a", versions: [{ ...stable, stream: "shared" }] } } }),
    ).toThrow(BasinError);
  });

  it("refuses a manifest that does not validate", () => {
    expect(() => parseManifest({ format: 2, tables: {} })).toThrow(BasinError);
    expect(() => parseManifest({ format: 1, tables: { t: { namespace: "a", versions: [] } } })).toThrow(BasinError);
  });
});
